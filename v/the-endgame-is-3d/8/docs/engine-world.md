# Dynamic world: `js/world3d.js`

Owner file: `js/world3d.js`. Two one-line hooks in `js/render3d.js` (see "Call sites"). Everything here reads `g`
and writes nothing to it; per-object state lives in `WeakMap`s.

`createWorld3D(ctx)` → `{ sync(g, dt, t), reset(g), dispose(), handles, api, debug() }`, one per game state, called
by render3d after the boss and the units and before the hero corpses and `fx.update`.

What it draws: props (`g.props`), scorches (`g.ashes`), craters (`g.craters`), critters and their corpses, adds,
the unit states the demo lacked, wall shots (`g.shots`, `g.stuck`, `b.arrows`, `b.pin`), water (`g.water`), smoke
(`g.smoke.clouds`). It works on every level with **no level module mapping at all**: models are found by name.

## 1. Props

One `InstancedMesh` per **model name** (a "batch"). A model is baked once into a single geometry: every mesh of the
record, material colours multiplied into vertex colours (× `COLOR_0`), so a model is one draw call (two with its
shadow) however many materials it has. All batches share one toon material (double-sided, vertex colours,
per-instance colour, per-instance dither fade). No outlines on props. Batches are refilled every frame from the
props inside the camera's ground rectangle (`ctx.seen` + margin); nothing is kept per frame, so wrap jumps, saves
and level cuts need no bookkeeping.

### Name resolution (`resolveProp`)

`kind` is the rules' kind (`p.kind`, or `spec.as`). `seed` is `p.seed`. A name exists if it is in `models.env` or
`models.props`. Variant counts are found by probing `…_1, …_2, …` and are **per state** (pines have 4 standing
looks, 2 fallen).

| `p.state` | tried in order |
|---|---|
| `up` | late in a fire (`burnT > burntAt × burnTime`, `burntAt` 0.55 unless the spec says; pine, oak and bush: never while standing): `<kind>[_v]__burnt`. Damaged (`hp < maxhp`) and `<base>__stage1` exists (`<base>` = the intact name, else the bare kind): `<base>__stage<k>`, `k = min(N, floor((1 − hp/maxhp) × (N + 1)))`. Else `<kind>_<seed % n + 1>`, else `<kind>` |
| `down` | `<kind>_<v>__down`, `<kind>__down_<v>`, `<kind>__down`; then the same with `ruin`, then `rubble`; else the intact name (rubble kinds `push: true` are born `down` and have no other model) |
| `gone` with `p.ash` | `<kind>[_v]__burnt` if modelled (a charred stump on the scorch), else nothing |
| `carried` | as `down` for push kinds; drawn at `boss.mouth(g)`, yawed with the boss |

No name → a toon box of the footprint (`p.w × p.h` or `2r`) in a colour hashed from the kind (`kindColor`), flat
when down.

### Look per instance

- colour: `spec.tint`; charring `lerp → #1a1410` by `min(0.85, 0.9 × burnT / burnTime)`; `× 1.9` while `p.hitT > 0`.
- fall (`up → down` seen between two frames; 0.34 s): `tip` = the standing model turns about its foot toward
  `p.fallA`, then the `__down` model yawed `−p.fallA`; `squash` = the standing model sinks to 14% height, then the
  `__down` model. Default: `tip` for round props taller than `max(6, 1.6 × width)` (trees), else `squash`.
  A kind with no fallen model stays tipped or squashed.
- yaw: rectangles whose long side disagrees with the model's are turned π/2 (fences running north–south). Fallen
  round props: `−p.fallA` (fallen models lie along +X). Rubble: a seeded yaw.
- dither fade: a standing prop at least 8 tall whose box lies on the sight line from the camera to the boss (feet
  or back) fades to 30%; on the line to the aim point (`view.mx, my`) to 45%. Eased. Its shadow stays.
- flames: on `p.burning`, tongues through `fx.layers.FLAMES`, a glow, embers and a grey puff. Where they stand:
  a tree (round footprint, falls by `tip`) burns over its **crown** (the model's width, not the trunk's `p.r`); a
  standing rectangle 8 or taller (a building) gets half its tongues along the middle of its long side near the top
  (the ridge) and the rest up its south wall, since anything inside the walls is hidden by the roof; everything
  else over its footprint as before. `fire: 'plain'` in a spec keeps the old footprint placement (for a module
  that adds its own roof or crown fire: forest, farms, village and wall do). Budget 130 tongues a frame (64 on
  low), spent nearest the middle of the picture first, a big thing before a small one.

### `props[kind]` spec (level module, all optional)

| field | meaning |
|---|---|
| `model` | name, or `(p, g, api) => name`. Wins over everything; return nothing for the default, `false` to draw nothing |
| `states` | `{ up, down, gone, carried }` each a name or `(p, g, api) => name` |
| `as` | resolve as another kind's names |
| `variant` | `(p, g) => 1..n` instead of `seed % n + 1` |
| `yaw`, `downYaw` | radians about Y (three `rotation.y`), or `(p, g) =>` |
| `scale` | number, `[x, y, z]`, or `(p, g, phase) =>` (`phase`: `'falling'` while the standing model tips or sinks, else `p.state`). `h`: lift |
| `fall` | `'tip' \| 'squash' \| false` |
| `fade` | `false`: never dither. `tall`: height used for fade and flames (default: the model's) |
| `fadeFor` | `(p, g, api) => 0..1` for a standing prop: the module's own reason to dither it (heroes hidden behind a house); the lower of it and the engine's boss / aim fade wins |
| `burntAt` | fraction of `burnTime` at which a standing prop swaps to its `__burnt` model (default 0.55; 2 = never) |
| `fire` | `'plain'`: flames over the footprint only (the module draws the roof or crown fire itself) |
| `tint` | hex / `THREE.Color` / `(p, g) =>` multiplied into the instance |
| `char` | `false`: no charring. `shadow`: `false`: the batch casts none (first use of a name decides) |
| `box` | `[w, h, d]` placeholder size |
| `draw` | `(p, g, api) => true` to draw it yourself with `api.put(...)` (several pieces: tower + banner) |
| `hide` | `true` (or `props[kind] = false`): world3d ignores the kind |

Built-in defaults (a module's spec is laid over them): `pine, oak` tip, seeded yaw and scale 0.88–1.14, `burntAt` 2;
`bush` squash, seeded yaw, scale 1.84–2.32 (the 2D bush is about 7 px across, the model 3.5), `burntAt` 2; `wheat, cabbage` no shadow, no fade; `barrel, crate` seeded fallen yaw.

## 2. Critters, corpses

Model `models.critter[spec.model || kind]`; a missing file `critter_<kind>.glb` is fetched once by itself
(`loadFiles`), a capsule blob meanwhile. Yaw from `c.face` (smoothed) or movement. Clips: `run` when `c.scared > 0`
or `c.bolting`, else `walk`, both **pinned to `c.walk`** (one loop per `stride`, default 2, run 2.8); standing:
`spec.idle(c, g)` → clip name (cow, pig: `graze` half the time), else `idle`. `c.hitT` flashes; `c.zapT > g.t`
flickers white/black at 18 Hz with sparks.

Rigid instancing (`rigid: true`; default for `chicken`, `rat`): one instance each in a batch, hop from `c.walk`,
a peck when standing. The model is `spec.rigidModel` from env (`chicken_rigid`) or the critter's own rest pose baked
(`'@<kind>'`).

Corpses (`g.corpses` with `c.critter`): the critter's `death` clip on the corpse's clock, then (after 1.2 s, or at
once when squished or rigid) the env model `corpses[kind].model || critters[kind].corpse` (`corpse_cow`,
`corpse_pig`, `corpse_chicken`, `cart_wreck`) as an instance. Squished: 1.4 × 0.3 with a blood pool; charred:
black, embers 6 s, smoke 9 s (also added to charred **hero** corpses); fades from 30 to 40 s.

`tintRoles` works on the merged critters and adds: assets3d repaints those roles in a copy of the vertex colours
(`instantiate(rec, { tint, bakedTint: true })`: each role scaled so its mean is the wanted colour), one copy per
tint. A critter with `variantKey` + `tintRoles` also leaves its body in its own colours (the rules' corpse does
not say whose it was: world3d matches it to the critter that stood within 8 px a frame earlier).

Pacing: in a running game no more skinned critter views are made in one frame than fit in 5 ms (at least 3); the
rest appear over the next frames. A frozen game (tools) gets them all at once.

`critters[kind]` spec: `model, scale, h (c, g), outline, rigid, rigidModel, hop, stride, idle(c, g), yaw: 'fx',
yawRate, clip(c, g, st, view) => want, tintRoles(c, g) => { role: hex } with variantKey(c, g) => string (views are
pooled per key: cow coats), corpse, sync(c, g, api, dt, t) => true (you drew it), hide`.
`corpses[kind]`: `model, scale, sync(c, g, api) => true, hide`.

## 3. Adds, king, unit states

Adds: `models.add[kind]` (fetched by itself if missing; the old `v.body` crash is gone). Clips: `spawn` synced to
`a.t` for 0.8 s; `attack` (casters `cast`; necro: `attack` = RISE, `cast` = soul steal) started 0.07 s in on the
rising edge of `a.swing`; `walk` paced; `idle`; bone rider `run` by `a.v` and `leap` synced to `a.modeT`, lifted by
`a.z` with a ground shadow. When an add leaves `g.adds` a copy plays `death` where it stood (2.4 s, fading).
Gnasher: `fur, fur_belly, fur_dark` tinted from `coatRamp(g.look)`. Necro: pips at sockets `pip_1, pip_2`, staff
`tip` lights on a cast. `adds[kind]` spec: `model, scale, outline, tintRoles, clip(a, g, st, view), sync(…) => true, hide`.

King and heroes go through render3d's hero path; world3d wraps `hooks.hero` once: king `cower` within 115 px of the
boss, `run`/`walk` when moving; `post` guards a slow `idle`; encased heroes frozen on the spot.

Drawn on top of the units: ice block (instanced, height by `encase / encaseMax`, puddle, glints, drips, frosted
tint), roots (frost patch + flakes), burning (flame tongues, glow, smoke; render3d chars), zapped (18 Hz
white/black, sparks), poison (green motes, tinge), stun stars. AFK `Z` is hud.js. Shattered heroes leave no corpse
(rules); the ice chunks (`g.ice[i].chunks`) are **not** drawn here.

## 4. Shots, water, smoke, craters

- `g.shots`: `props.arrow` / `env.ballista_bolt` (box if missing) along `(vx, vz, vy)` at height `z`, a shadow
  splat under it. `g.stuck`: buried at its pitch or lying flat, dither-fading in its last second. `b.arrows`: on
  the back through `boss.onBack`. `b.pin`: a 2.1× bolt through the boss into the ground.
- `g.water`: one sheet over the seen ground; a `cols × rows` data texture (bilinear, so shores are soft; repeats on
  `wt.wrap`), toon bands, ripples, foam line; rubble-filled cells as stones. Re-uploaded when the cells change.
  Level: `water: false` (draw your own) or `{ shallow, deep, foam, h, cell(g, i, j, v) => 0 | 1 | 2 }` to mark cells
  (0 hides one, e.g. a drawbridge the module draws). Splash parts add rings.
- `g.smoke.clouds`: 2–3 soft puffs each on `fx.layers.NORM`. Level `smoke: false` turns it off.
- `g.craters`: `crater_1..n` scaled to `c.r` on a dark splat (splats only if not modelled). Level `craters: false`.

## 5. `api` (third argument of spec functions) and `worldSync`

`put()`, `splat()` and `flame()` only count between world3d's own `begin()` and `end()`, so they do **nothing**
from a level's `under()` (wiped by `begin()`) or `over()` (after `end()`). A level that draws its own instances
exports **`worldSync(g, api, dt, t)`**: called once a frame inside `sync`, after the props and before the critters
(wall, city and castle use it; farms uses it for off-map scenery). `ctx.world` in `under/over` is still the same
`api`, good for `has`, `baked`, `models`, `C` and the like.

`put(name, { x, y, h, rot | q, s | sx, sy, sz, color, fade }, { shadow })` → bool (one instance this frame; `'#box'`
is the unit box), `splat(x, y, rx, ry, rot, hex, alpha, h)`, `flame(x, y, base, height, width, seed, alpha)`,
`has(name)`, `baked(name)` → `{ h, sx, sz, r, tris }`, `propName(p)`, `seenBox(x, y, margin)`, `kindColor`, `C(hex)`,
`g, dt, t, layers, seen`, `view, fromModel, tintView, animate, track, heading, glow, models, THREE`, `debug()`.

## 6. Call sites in render3d.js

- `syncRare`: its ash discs are skipped when `S.world.handles.has('ashes')`.
- `S.frame`: `world: S.world?.api` added to the level ctx.

## 7. Testing

Dev server `PORT=3152 node tools/dev.mjs`. On localhost `window.__w3d` is the world drawn last:
`__w3d.debug()` → `{ batches: { name: n }, splats, calls, tris, props, culled, flames, fading }`.

```js
const B = __bh3, W = await B.world(), T = W.TEST, P = await import('/the-endgame-is-me/js/props.js');
await B.jump(3); B.freeze(true); const g = B.g, b = g.boss;
for (const p of g.props) if (Math.hypot(p.x - b.x, p.y - b.y) < 110 && p.state === 'up') p.id % 2 ? P.ignite(g, p) : P.knockDown(g, p, 0);
B.step(60);                                             // crops flattened and burning, then scorches
T.spawnAdd(g, 'necro', b.x + 30, b.y); T.summon(g);     // adds; T.hurtAdd(g, a, 1e6) for the death copy
const u = g.units[0]; u.encase = u.encaseMax = 2; u.burn = { t: 1.5, dir: 0, turn: 0 }; u.zapT = g.t + 2; u.poison = { t: 3, dps: 0 }; B.shot();
T.spawnKing(g, { x: b.x + 60, y: b.y });
b.arrows.push({ lx: 3, ly: -2, a: 2.2, t: 0, life: 4 }); b.pinned = 9; b.pin = { lx: -2, ly: 1, a: 1.4, t: 0 };   // level 5
P.hurtCritter(g, g.critters[0], 999, 'fire'); P.fillWater(g, x, y, 2);
```

Verified 2026-12-07 (headless Chrome, SwiftShader, 1280×720) by screenshots of: farms (fields flattened, burning,
scorched; critters, squished and charred bodies), village, forest (fallen and burnt trees), the wall (moat, rubble
fill, damage stages, arrows, pin, carried block), all ten core adds, hero states and the king, craters, the fade.
`tools/check.mjs --level 1…8` all exit 0.
Cost on the farms (613–652 props): world3d's batches are 31–41 draw calls and 34–90 k triangles a frame, shadow
pass included, of a frame total of 182–203 calls and 0.76–1.02 M triangles (grass is most of it); sync ≈ 1 ms.

## 8. Gaps / needs from others

- Level modules: kinds whose models do not follow the naming need `props[kind].model` (`city_pub`, `city_shop`,
  `city_house` north/west sets, every `castle_*` tower type and `castle_base`: boxes today). List `env_forest.glb`
  in `assets` wherever oak/pine/bush can fall (their `__down` models live there), and mark drawbridge cells with
  `water.cell`. Keep grass out of water.
- No outlines and no emissive on baked props (emissive is mixed 60% into the colour).
- `post` guards and AFK only slow their `idle`; there is no guard clip.
- Zap is a white/black flicker, not the 2D x-ray skeleton. Ice chunks are fx3d's (`doIce`); the Ice Floor wall
  fold is nowhere.
- Skinned critters are one view each (culled to the seen ground): 100 villagers on screen would still be 100 draws
  (their making is paced, see 2).
- The dither fade also fires for the aim point behind a house; set `fade: false` per kind if it distracts.

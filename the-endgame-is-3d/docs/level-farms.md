# Level 3, THE FARMS: `js/levels3d/farms.js`

The 3D twin of `the-endgame-is-me/js/levels/farms.js`'s `art` block. It reads `g.map.fields / yards / spurs`,
`g.props`, `g.critters` and writes nothing to `g`. Assets: `env_farms.glb`, `env_forest.glb` (the hedgerow's oaks and
bushes fall and burn with the Low Wood's models), `critter_cow.glb`, `critter_pig.glb`, `critter_chicken.glb`
(`add_skel_cow.glb` and `add_skel_pig.glb` load at boot). No Blender file was changed.

## What the module does

| hook | what |
|---|---|
| `planFor(m)` (exported, cached per map) | everything the module adds to the rules' map, worked out once: the fields beyond the edges (`patches`), mills, far farmsteads, paddocks, the `dress` list, and one 975 x 215 RGBA grid (2 px cells, x -120..1830, y -160..270): R = field (soft at the headland), G = yard ellipse, B = nearness to a spur, A = crop and furrow phase. The ground shader, the grass and the scenery all read that grid, so they agree. Also `field(x, y)`, `yardD`, `pathD`, `open(x, y, pad)` |
| `ground(m, ctx)` | returns **its own material** (`ctx.toon` + `ctx.patchWorld`, key `ground-farms`), not a block for the engine's wrapper: that wrapper fades everything past the map to one flat colour, which would wash out the fields beyond it. Paints, in this order: the summer meadow (`MEADOW_GLSL` with warmer greens); trodden yards (`rx 46, ry 22`, pale packed earth, grassy rim); tilled fields (furrows east-west every 3.5 px so a ridge runs under every crop row, three browns, straw or leaf flecks, a soft headland, nothing within 5 px of the track); the cart track along `trackY(x) = 98 + sin(x/95)*20 + sin(x/37+1)*4` and the spurs (two ruts 4 px apart, worn earth, grass down the crown, 9 px wide); wildflower drifts on open grass; a cool haze far from the map. Every edge is read through a slow noise so nothing is ruler-straight. The track runs on off both ends of the map |
| `decorate(m, ctx)` | `ctx.place` for the far fields only: one `field_wheat_row` / `field_cabbage_row` per crop row, stretched to the field's width, double-sided, bending in the wind (about 600 to 850 instances, 2 batches, no shadows). Also makes the standing-wheat batches (below) |
| `grass(m, ctx)` | `ctx.scatterGrass`: none in fields, yards or on the track, thin on the yard rims and the track's crown |
| `worldSync(g, api, dt, t)` | world3d calls this between its `begin()` and `end()`. Puts the part of `plan.dress` the camera sees (binary search on x) into world3d's own prop batches with `api.put`: hedgerow bushes and oaks, paddock fences and hay, mills and their turning sails, far barns and huts, scarecrows, the back line of oaks, flower clumps. One draw call a model, and most are batches the rules' props use anyway. Also uploads the standing-wheat batches, and adds the extra flames on burning barns, huts, oaks, hay and crops (`BIG_FIRE`, `SMALL_FIRE`; see Review) |
| `over(g, ctx, dt, t)` | the thread of smoke from every standing, unlit farmhouse (5 puffs on `ctx.fx.NORM`; render-only in 2D too), also on the far farmsteads |
| `props`, `critters` | below |
| `dispose(ctx)` | frees the mask texture and the wheat batches |

Palette: a warm hazy afternoon (`background, fog, sky, hemi, sun, fill`) and the effects' colours (`dust, foot, clod,
crack, leaves`: pale dry earth, straw and leaf). Default camera.

Performance (headless Chrome, SwiftShader, 1280 x 720, low quality): the empty level 154 to 188 draw calls and 0.47 to
0.52 M triangles; with a 5-man 205 to 242 and 0.52 to 0.65 M; the busiest view staged (40-man raid, every second prop
in view on fire, necromancer and both bone adds) **428 calls, 0.99 M triangles**, of which world3d's batches are 57
calls. The level itself stays near 180; the rest above 300 is the 50 heroes (three draws each). Build 16 to 40 ms on a
warm page (the plan 5 to 8 ms; the rest is the engine instancing 7 300 tufts).

## Mapping: props

Names are found by world3d's rule `<kind>_<seed % n + 1>[__down]`; the spec only adds yaw, scale, tint.

| kind | n | up | down | gone | spec |
|---|---|---|---|---|---|
| `barn` | 3 | `barn_1..3` | `barn_N__down` | nothing + scorch | door south (to the camera, as the 2D sprite; turned to the track the farms south of it would show a blank back wall); squash fall; dither fade when the boss is behind it |
| `hut` | 2 | `hut_1..2` | `hut_N__down` | scorch | doorway turned to the track (farms north of it) or across the yard (farms south); smoke wisp |
| `hay` | 3 | `hay_1..3` | `hay_N__down`, yawed `-fallA` | scorch | seeded yaw, scale 0.95 to 1.1 |
| `fence` | 2 | `fence_1..2` (north-south ones turned by world3d) | `fence_N__down` | scorch | no fade |
| `wheat` | 4 | `wheat_1..4`, yaw within 0.15 rad, height 0.92 to 1.18, one of nine warm or cool tints | `wheat_N__down`, yawed `-fallA` | scorch | standing wheat is drawn by the module (`props.wheat.draw`): one instanced mesh per look with the grass's sway. A plant that is hit, lit or trampled goes back to world3d the same frame (the fall, charring, flames) |
| `cabbage` | 4 | `cabbage_1..4`, same yaw and tints | `cabbage_N__down`, yawed `-fallA` | scorch | world3d |
| `oak` | 4 | env.glb / env_forest.glb | `oak_N__down` | scorch | world3d defaults |
| `bush` | 4 | env.glb / env_forest.glb | `bush_N__down` | scorch | scale 1.84 to 2.32 (`BUSH_K` 1.6 x world3d's default), the 2D sprite's 7 px; the dressing's bushes are scaled to match |

Burning (tint, flames, smoke), the hit flash and scorches from `g.ashes` are world3d's.

## Mapping: critters, corpses, adds

| kind | model | notes |
|---|---|---|
| `cow` | `critter_cow.glb`; corpse `corpse_cow` | every third (`seed % 3 === 0`) is white with black patches. The GLB arrives merged with the brown coat already in its vertex colours, so a role tint cannot reach it: `critters.cow.clip` (which returns nothing) repaints the `fur, fur_head, fur_spot, fur_dark` vertex ranges on a copy of the geometry for the white cows' pool of views (`variantKey`). Corpses are brown, as in 2D |
| `pig` | `critter_pig.glb`; `corpse_pig` | world3d defaults (graze half the time) |
| `chicken` | `chicken_rigid` instanced with a hop and a peck; `corpse_chicken` | world3d defaults |
| `skel_cow`, `skel_pig` | `add_skel_cow.glb`, `add_skel_pig.glb` | world3d defaults |

## Beyond the map (scenery only, none of it is in `g`)

North: a verge, a row of fields with three windmills (sails turn with the map wind), a hedgerow of bushes and oaks
at y about -55, a second row with four or so farmsteads and paddocks, a back line of oaks at y -118 and -136. South:
a thin hedge at y 183 to 187 and a row of fields from y 188. Both ends: a field either side of the track. At 16:9 the
camera sees the ground from about y -70 to y 200; the page letterboxes other shapes to 16:9, so the second northern
row is rarely on screen. Nothing tall stands south of the map.

## How to stage things

```js
const B = __bh3, W = await B.world(), T = W.TEST, P = await import('/the-endgame-is-me/js/props.js');
B.newRun(); B.freeze(true); B.g.rng = W.makeRng(12345); await B.jump(3);   // same seed in 2D: __bh, B.level(3)
const g = B.g, b = g.boss, ty = x => 98 + Math.sin(x / 95) * 20 + Math.sin(x / 37 + 1) * 4;
b.x = 560; b.y = ty(560); for (let i = 0; i < 30; i++) { g.cam.x = b.x - 160; B.step(1); }       // any farm
for (const p of g.props) if (Math.abs(p.x - b.x) < 170 && p.state === 'up') p.id % 2 ? P.ignite(g, p) : P.knockDown(g, p, p.id);
g.critters.forEach((c, k) => P.hurtCritter(g, c, 999, ['melee', 'fire', null][k % 3]));          // squished, charred, plain
T.spawnAdd(g, 'necro', b.x + 20, b.y); T.spawnAdd(g, 'skel_cow', b.x + 30, b.y - 14); T.spawnAdd(g, 'skel_pig', b.x + 34, b.y + 12);
T.spawnRaid(g, 40, true);
const F = await import('/the-endgame-is-3d/js/levels3d/farms.js'), plan = F.planFor(g.map);      // plan.mills, steads, paddocks, dress
B.R.debugCam = { x: plan.mills[0].x, y: plan.mills[0].y + 6, dist: 130, pitch: 0.5, h: 16 };
```

The level has no events, banners or cutscenes of its own (survey section 6).

## Verified (2026-12-07, headless Chrome, SwiftShader; every picture looked at)

Same seed in 2D and 3D at x 40, 400, 560, 790, 860, 1050, 1670: fields, yards, track, spurs, barns, huts, pens, hay,
hedgerow and animals at the same places. Each kind standing, falling, down, burning, burnt out with its scorch; a
barn knocked flat and one burnt standing; trampling a swath through wheat and breathing fire on the rest; the dither
fade with the boss behind a barn and a hut; cows of both coats, pigs, hens, all three corpses plain, squished and
charred; the bone cow and bone pig; heroes beside a barn, in wheat and by a cow for size; mills, paddock, scarecrow,
far farmstead, both ends, the southern edge. `tools/check.mjs --level 3 --frames 1500`: exit 0, no errors, no
warnings, nothing never drawn. `tools/scenes.mjs --only level3`: no errors.

## Engine edits

None.

## Needs from others

- **world agent**: `tintRoles` cannot recolour a merged critter or add (`mergeSkinnedParts` bakes role colours into
  vertex colours), so the gnasher's coat tint in `syncAdds` has no effect either. A fix in `instantiate()` could
  repaint `geometry.userData.roleRanges` (it would need each range's original colour recorded). Until then the cow
  uses the workaround above; `critters.cow.tintRoles` is already there for that day.
- **world agent**: a `sway` option on prop batches would let world3d draw the standing wheat itself; the module's
  `props.wheat.draw` could then go.
- **core**: a way for a `ground()` block to opt out of the fade past the map would let this level use the engine's
  wrapper again.

## Known gaps

- Cabbages do not move in the wind (only wheat and the far fields do).
- White cows die brown, as in 2D (a corpse record has no seed).
- The chimney wisp is five soft puffs, not a modelled plume; the mills' sails do not slow or stop.
- The far farmsteads' barns and huts look like the real ones but cannot be reached or wrecked (they stand at y -80
  and beyond, past the hedgerow).
- A first build can happen before `env_farms.glb` lands: the far fields and the swaying wheat appear when the engine
  rebuilds the level a moment later.

## Review (2026-12-08, second agent, fresh eyes)

Method: the same seed (12345) in 2D and 3D at x 40, 230, 400, 600, 800, 1000, 1200, 1400, 1670; a farm half knocked
down and half alight at 0.13 s, 1 s and 13 s; everything in view alight at 0.75 s and 3 s; livestock killed three
ways with both bone adds; a 40-man on top of a fire; close shots of both kinds of farm, crops, corpses, heroes by a
barn and in wheat, the fade behind a barn and behind a hut, a mill. Every picture opened. Pictures and scripts:
`C:/Users/twill/AppData/Local/Temp/claude/s/293681103951/scratchpad/lv-farms/rev/`.

Found the builder's report accurate on layout: fields, yards, track, spurs, barns (right roof and door variant),
huts, pens, hay, hedgerow, animals (both cow coats) and scorches are where 2D has them at all nine places; no
placeholder boxes; nothing floats or sinks; no console errors or warnings. Three things did not hold up:

| found | fixed |
|---|---|
| **Bushes were half the 2D size** (model about 3.5 across, world3d's default scale 1.15 to 1.45; the 2D sprite is 7 across). From the game camera the 18 or so hedgerow bushes on the map, each worth points and Chaos, read as grass tufts | `props.bush.scale` = 1.6 x the default; the dressing's bushes scaled to match |
| **Big burning things showed no fire.** world3d spends its flame budget (56 tongues on low, 110 on high) nearest the middle of the picture, one a crop, so with a field alight a burning barn, farmhouse, oak or haystack to one side only darkened, and the far half of a burning field had smoke but no flames. In 2D every burning prop carries flames | `worldSync` adds its own tongues with `api.flame`: barn 7, hut 4, oak 4, hay 2 (up to 90 a frame), standing on the south face of the roof, cone or crown (a first try put them at the model's middle, inside the roof, where the depth test hid them); and one small tongue on every second burning crop, fence rail and bush (up to 110 a frame on low, 220 on high) |
| `over()` read `ctx.seen` without a guard (a throw there turns the chimney smoke off for good) | guarded |

Checked and left alone: a prop knocked down keeps its standing model for the first third of a second (world3d's fall
tween, quadratic), which looked like a stale frame in a shot 8 steps after the knock; it is not. Haystacks on the
farms south of the track stand behind the barn and only their tops show: the same in 2D (the sprite sorts behind the
barn). The hut fades to 30% when the boss is behind it (picture `fade-hut-3d.png`).

`tools/check.mjs --level 3 --frames 6000` after the fixes: exit 0, 0 errors, 0 warnings, nothing never drawn (bot
reached Chaos 38% with fields, pens, huts and barns burnt out; build 17 ms).

Busiest view staged after the fixes (40-man raid, 45 heroes and 2 pets, necromancer and both bone adds, everything
in view alight): **388 draw calls, 0.92 M triangles** (world3d's batches 51 calls). Empty level 154 to 187 calls,
0.47 to 0.57 M. The extra flames are instances on fx3d's one FLAMES mesh: no draw calls added.

### Still open

- Over the 300-call aim only with a raid on screen (three draws a hero): not the level's to fix.
- The dressing looks like the real thing: the fields past both ends of the map and south of y 188 cannot be trampled
  or lit, and the boss's fire can reach them from the arena's edge. Left as the builder made it (it fills what the
  wider 3D view shows); a duller tint or a hedge in between would mark them as out of play if the owner minds.
- Bushes are 700 to 1020 triangles each (a forest model), more than a barn; about 60 can be in view with the
  dressing. It did not show in the counts above, but a lighter far bush would be welcome.
- Charred livestock come out dark brown rather than charcoal (world3d's corpse tint).
- First build of the level on a cold page took 238 ms once (shader compile); 17 ms after.
- As before: cabbages do not sway, white cows die brown (as in 2D), far farmsteads cannot be reached.

### Needs from others (added)

- **world agent**: the flame budget should favour big props (a barn before a cabbage) or scale with what burns;
  then `BIG_FIRE` / `SMALL_FIRE` in this module can go. Bush default scale is half the 2D size on every level
  that has bushes (forest too).

### Engine edits

None. Files touched in the review: `js/levels3d/farms.js`, this file. No Blender or GLB changes
(`assets/manifest.json` was rewritten by `check.mjs`).

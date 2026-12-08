# Level module: the fen (the secret level, `id: 'fen'`, `__bh3.jump(8)`)

File: `js/levels3d/fen.js`. 2D source: `the-endgame-is-me/js/levels/fen.js`. Assets: `env_fen.glb`,
`critter_fen_steer.glb`, `critter_fen_mino.glb` (see `assets/README-fen.md`). Key scenery on `g.map.level.id`, never
on `g.map.n` (it stays 5 here).

An endless night marsh: one 720 × 480 tile wrapping on both axes. There are **no props** in the rules, so there is no
`props` table. The level is its ground, a scatter, the dark, two critters, craters and blasts.

## What the module does

| part | how |
|---|---|
| ground | `ground()`: land or shallow water straight from the rules' grid `g.map.marsh.a` (180 × 120 cells of 4 px, 1 = water). `ctx.mask(..., { cell: 4 })` bakes one texel per cell: `r` the shore softened by a 1-2-1 blur (0.5 is the bank, so the line stays on the cells' edges with corners rounded, plus a painted wobble under 2 px), `g` cells out into the water / 8, `b` cells in from the bank / 8, `a` a random. The shader paints moss and sedge patches, wet mud toward the water, a peat lip lit or shaded by which way the bank faces the moon (north-west), water from green shallows to dark deeps with drifting glints, duckweed, a bright waterline. The texture repeats with the tile; the painted noise does not, so no lap looks stamped. Flat at Y = 0: the "land 1 px higher" is painted, not modelled |
| scatter | `decorate()`: **the 2D loop itself** (`for i < w*h/60`, `x = floor(hash(i,3)*w)`, `y = floor(hash(i,7)*h)`, `t = hash(i,11)`, same `hash` from `art.js`), so pads lie on the same water and reeds stand on the same land as in 2D. Plus a fringe of reeds on land cells touching water, and a few tussocks, stumps and logs on open land (ours) |
| scatter drawing | not `ctx.place`: as instanced batches (12 kinds × materials × chunks × laps) it cost about 190 draw calls. Each model is baked once (material colours into vertex colours) and all plants of a 240 px chunk are written into two meshes, still and swaying (`ctx.add`, tiled): 12 meshes a tile, about 2,750 plants, 139 k triangles, no shadows cast. Sway: the engine's grass bend, phase from the plant's place in the tile |
| the dark | one screen-filling sheet (`fen-dark`, `renderOrder 1.5`, no depth test): each pixel finds its point on the ground and dims by its distance from the boss with the 2D numbers (0 to 30 px, 0.45 at 100, 0.78 at 170), going on to 0.93 by 400 px. Colour `#04070f`. It is drawn after everything solid and the ground splats and before the decals, particles and glow points, as 2D lays its gradient under the particles: blasts, rings, sparks and wisps stay bright. Palette: night sky, cold moon, no hills or clouds; fog pulled in (`camera()`: near 0.98 ×, far 2.3 × the camera distance) |
| will-o'-the-wisps | 40 a tile (2D: 7 per screen, the same density), hung over water where they can, drifting with the 2D formula in world space; glow points plus a pool of their light on the ground. Drawn at the lap nearest the camera |
| mist | faint soft pools flat on the ground (`DEC` discs, not point sprites: see Review) on a 52 px grid over what the camera sees, stronger over water and near the boss |
| wading | rings running out from the boss, steers and the Minotaur while the rules say shallow; steers sink 1.1, the Minotaur 1.4 (the boss cannot: it is boss3d's) |
| craters | world3d draws `crater_1/2` (by `seed`, scaled to `k.r`). The module adds `crater_pool` in its own instanced mesh (cap 90): scale `(k.r / 8) × (0.1 + 0.6 × min(1, k.t / 2)) / 0.7` |
| blasts | `over()`: for each `g.fen.booms` entry a white-hot swell for its fuse; for each crater younger than 2.2 s a flash that lights the ground (0.35 s), nine painted lobes of fire rolling up with sparks (0.8 s), black smoke. The rules' own ring, flame, dust and mud parts are fx3d's |
| Minotaur's health | a 24 × 2 red bar on ink, a camera-facing card 31.5 over his feet, drawn over everything |
| cutscene `'mino'` | `over()`: while `g.scene.kind === 'mino'` and `t < 2.3` the Minotaur is drawn from `g.scene.x, y` facing south, playing `death`, sinking 80% of his height, fading, washed `#b04aff`. The pit, puddle and motes are fx3d's; the boss being pulled in is boss3d's |

## Critters

Both are drawn by the module (`critters[kind].sync` returns true), with views from world3d's own pool.

| rules | model | yaw | clips | extras |
|---|---|---|---|---|
| `fen_steer` | `critter_fen_steer.glb` | the way the rules walk it (at the boss, with the weave), smoothed; dancers east or west by `c.fx` | `walk` at `pace / 9`; `dance_pair` when `c.dance.partner` is alive else `dance_solo`, pinned to `c.dance.t`; `idle` | hit flash; a fuse spark riding the `body` bone (found from the `spark` material), faster and brighter within about 46 px of the boss |
| `fen_mino` | `critter_fen_mino.glb` | `c.face`, smoothed | `swing` pinned to `m.atk`; `roar` pinned to `m.t`; `wind`; `charge`; `laugh` in `gloat`; `walk` at `pace / 17`; `idle` | red pulse `#ff3a1a` in `wind` and `roar`, a shudder in `wind`, hit flash, two red eye lights on the `head` bone; coat tinted a shade lighter than the GLB so he reads in the half dark |

Neither leaves a corpse (rules). No fallback is needed: without the model `sync` returns false and world3d draws its blob.

## How to stage

```js
const B = __bh3, P = await import('/the-endgame-is-me/js/props.js');
B.start((await B.world()).createGame(4242)); await B.jump(8); B.freeze(true); B.step(80);   // same marsh as 2D with this seed
const g = B.g, b = g.boss;
P.addCritter(g, 'fen_steer', b.x + 40, b.y + 10); g.fen.pause = false; g.fen.waveT = 30;     // steers; let them walk in: blast, crater
g.critters.length = 0; g.fen.wave = 9; g.fen.pause = true; g.fen.waveT = 0; B.step(2);       // wave 10 (23 steers)
g.critters.length = 0; g.fen.wave = 10; g.fen.pause = false; B.step(2);                      // the Minotaur
const m = g.critters.find(c => c.kind === 'fen_mino');
m.mino.swingT = 0; m.x = b.x + b.r + 10; m.y = b.y;      // swing      m.mino.roarT = 0 (within 120 px): roar
m.mino.chargeT = 0; m.x = b.x + 100;                      // wind, then charge
P.hurtCritter(g, m, 1e7); B.step(3);                      // the 'mino' cutscene (g.scene)
b.dead = true; b.deadT = 0; B.step(30);                   // steers dance, the Minotaur gloats
```

Walk 30 × `B.step(60, { ax: 0.8, ay: -0.6 })` to cross the wrap on both axes.

## Verified (headless Chrome, SwiftShader, 1280 × 720, seed 4242; pictures looked at)

Start against 2D at the same seed (same shores, island and inlets); close on the boss and the bank; steers on land
and wading; fuse, blast frames, craters filling; a 23-steer wave; the Minotaur walking, swinging, roaring, winding,
charging, gloating; the cutscene at 0.4 to 4.8 s; past the wrap on both axes (no seam); dancers; `renderTo` (the
attract inset). `tools/check.mjs --level 8 --frames 1500`: exit 0, no errors, nothing never drawn.

| view | draw calls | triangles |
|---|---|---|
| arrival, nothing about | 62 | 235 k |
| 23 steers on screen | 178 | 296 k |
| check.mjs bot mid-fight | 90 | 332 k |

Level build: about 10 to 20 ms (two distance sweeps, the mask, 187 k vertices merged).

## Engine edits

None.

## Asset edits

`blender/critters_fen.py`: the steer's eyes made smaller (sclera 0.3 → 0.21, pupil 0.13 → 0.1; the owner finds big
eyes "bugged out"); `critter_fen_steer.glb` rebuilt (`-- --only steer`), `README-fen.md` and `manifest.json` updated.

## Needs from others

- boss3d: the boss does not sink when it wades (steers and the Minotaur do). A hook to lower the boss by about 1.5
  where `g.map.level.bossSlow` says water would finish it.
- world3d: skinned critters are one view each: a late wave is about 5 draw calls a steer (mesh, outline, shadow).
  Overlapping waves of 40 would near 300 calls. Instancing skinned critters, or dropping outlines far from the boss,
  would fix it.
- hud: the Minotaur's bar is a 3D card, not on the overlay; if hud.js wants to own it, set `st.bar.g.visible = false`.

## Known gaps

- Only the 40 craters nearest the boss clear their plants (see Review); the other 50 of a full 90 are out in the dark.
- Land and water are one flat plane; the bank's height is paint.
- The Minotaur's melt uses whole-model opacity, so limbs show through each other as he fades.
- The steer's `death` (swell) clip is unused: the rules remove a steer in the step it dies. The fuse is shown as a
  glow at `g.fen.booms`.
- Mist is very faint; heroes never come here, so nothing was tuned for them in the dark.

## Review (2026-12-08, second agent)

Played 3D against 2D at seed 4242, same steps, same places: six spots on the tile (start, (120,100), (600,380), the
wrap corner (712,472), (360,20) in the lake, (200,400)), wave 3 walking in, first blast and its crater at five ages,
wave 10 (23 steers), the Minotaur entering, swinging, roaring, winding, charging, the `mino` cutscene at seven
times through to the drop into the city, and the boss dead (solo and paired dancers, the gloat). Shores, islands,
pads, crater spots and every actor's place agree with 2D; no seam at the wrap; no console errors or warnings from
this level. `check.mjs --level 8 --frames 6000`: exit 0, no errors, no warnings, no mismatches, nothing never drawn.

Found and fixed (all in `js/levels3d/fen.js`):

| found | fix |
|---|---|
| A hard straight line across the water south of the boss, fixed in the world. It was the mist: fx point sprites have one depth, so a big sprite hung 2 to 4 px up is cut where the ground comes nearer than its middle | mist is now soft discs flat on the ground (`L.DEC`, `D_DISC`), a little stronger so it can be seen. The blast's flash and fuse swell (the other big low sprites) are lifted as they grow |
| The Minotaur could hardly be seen walking in from the dark (2D: a dim brown figure all the way); only his bar showed | his coat gets its own light by how dark his spot is (`glow` up to 0.58 of `#c98a5c`), and his eye lights grow with it |
| Craters did not clear the reeds and pads standing in them (2D paints the crater over them) | each plant vertex carries its plant's foot (`aBase`); both scatter materials fold away plants inside any of the 40 craters nearest the boss (uniforms `uCr`, `uCrN`), opening with the blast |
| Steers appeared at full strength inside the picture: the rules put them down 142 to 240 px out, which the 3D camera sees | a steer fades in over its first 0.9 s (outline held back until it is solid) |
| Draw calls: about 5 a steer | beyond 180 px from the boss (165 coming back) a steer has no outline and casts no shadow: the dark hides both. About 3 calls there |
| The fire of a blast ended as flat orange cloud for its last half | it cools to ember red and shrinks as it thins, and fades sooner |

Cost now (1280 × 720): arrival 62 calls / 235 k triangles; wave 7 closing in (17 steers) 152 / 281 k; the bot mid-fight
108 / 338 k; forced worst case, three waves stacked (45 steers on screen) 287 / 355 k.

Still open:

- The Minotaur is 25.5 tall as specified, but the 3/4 camera foreshortens him: he covers about half the screen height
  he does in 2D and is no taller on screen than the boss is long. Scaling him would change how his 6 px reach reads
  against the rules, so it is left for the owner to decide (`fromModel(..., k)` in `actor`).
- `SLOWED` (the roar) is drawn under the boss's thought bubble: both are hud.js texts at the same height.
- The Minotaur's bar is a 3D card: the level banner is drawn over it, and it is not dimmed by the dark as in 2D
  (kept: it is how he is found).
- The boss does not sink when wading (boss3d); 2D shows nothing there either, so nothing is lost.
- Late in a long fight more than 40 craters can be near the boss: the furthest keep their reeds.
- Point sprites near the ground are cut by it in every level (fx3d): see "Needs from others".

Needs from others (added):

- fx3d: big point sprites close to the ground are cut straight across (one depth per sprite). A depth bias toward
  the camera by half the sprite's size in the point shader, or soft depth, would cure it for every level.

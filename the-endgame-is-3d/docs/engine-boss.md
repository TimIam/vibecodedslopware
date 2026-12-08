# The boss in the engine (`js/boss3d.js`)

Owner files: `js/boss3d.js`, `tools/looks.mjs`. One edit elsewhere: `js/render3d.js` imports `bossPortrait` and offers
it as `R.bossPortrait` (two lines, see 5). Contract with the model: `docs/boss-rig.md`; exact meshes, bones and clips:
`assets/README-boss.md`. `assets/boss.glb` was rebuilt with every part module present (43 part meshes, 26 clips,
2.3 MB).

## 1. Interface (unchanged for render3d.js, world3d.js, fx3d.js)

`createBoss3D(ctx)` -> `{ sync(g, dt, t), view(), object(), mouth(g), onBack(lx, ly, localYaw, sink, outP, outQ),
backTop(), reset() }`. Exports: `BOSS_K` (0.84), `BOSS_HIT`, `BOSS_CLIP`, `BOSS_PACE`, `bossHook`, `bossPlaceholder`,
`bossPortrait`. The view is `{ root, inst, mats, mouthTip, k, info, bones: { body, spine, neck, head }, st }`;
`view().inst.curName` / `.cur.time` say which clip is playing and where (the tools read them).

- `mouth(g)`: world position of `mouth_<look.head>`, the tip of the head worn (with the Long neck it is 3 px further
  out and 2 px higher). Fire, the beam and the carried prop (world3d's `drawCarried`) all start there.
- `onBack(...)`: as before, but the height comes from the parts this look shows (see 3).

## 2. The look

- The view is keyed on the 2D `bossKey(look)` (every part index, `fur`, `cow`). A change of `g.look` mid-game swaps
  the view on the next frame and keeps its clocks (pace, flinch, landing), so nothing restarts.
- `buildBoss(look)`: clones the GLB, removes every part node the look does not show (rule of boss-rig 1.1: exact
  node names, `__legs<j>` by leg count, `userData.hide_legs` hides the `legs_*` mesh for tentacles), moves the
  `head` bone to `head_long` for `neck === 3`, then **folds what is left into one skinned mesh per material** on one
  skeleton (default look: 13 draws instead of 26, before outline and shadow). Merged geometry is cached per part set
  (24 sets kept). Meshes are named `boss_<material>`; nothing in the view is named after a part any more.
- Outline 0.3 on everything but `leaf` and `glint`.
- Legs None needs no body drop (the slug foot fills the gap, boss-rig 1.1); nothing is lowered.
- Coat: no `fur`, no `cow` -> the GLB's brown. `fur` -> `fur` and `fur_spot` both tinted `coatRamp(look)[4]`. `cow` ->
  `fur` to the white coat's light end, `fur_spot` to the picked fur's light end or `#46352a` (art.js `COW_DARK[4]`).
  Every other role keeps its GLB colour.

## 3. The back (rider, sigil, arrows)

Per part set, a 1 px grid of the highest bind-pose vertex of everything visible **except** the tail, the head, the
horns and the roles `leaf`, `wing`, `wing_bone`, `glint`. Heights are capped at 15.6 model units. So the horse guy
sits on the shell, on the plate tips, on a mushroom cap, and on the fur between the wing roots. The point then rides
the `body` / `spine` bones as before.

## 4. Clips (`bossHook`)

Priority: dead > airborne or in the vortex (`fall`) > ability > `stunned` (`b.stunT`) > `pinned` > `land` > evade >
moving > flinch > idle.

| state | clip | driven by |
|---|---|---|
| swipe, stomp | `swipe` / `stomp`; odd strikes `swipe_2` / `stomp_2` (twins cloned at build) | pinned to `a.t * hit / wind`; when `a.t` rewinds and `a.n` goes up the twin crossfades in |
| tail | `tail`, odd strikes `tail_b` (mirrored, as the ring's `flip`) | pinned to `a.t` |
| summon, ice, breath, roar | own clip | pinned to `a.t * hit / wind` |
| beam | `beam_wind` then `beam_hold` loop while `a.fired` | |
| charge | `charge_wind` -> `charge_run` -> skid (`charge_wind` held at 0.3 during `a.pause`) -> `charge_run` home; last level `charge_leap` at `0.5 * a.jt / T`, lifted by `a.z`, then `land` | the model **turns round** in the skid and comes home head first, then turns back (the 2D sprite slides home backwards) |
| haste | `haste` once on cast; moving with `b.haste` above 34 px/s uses `evade_run` | |
| drop-in | `fall` while `b.z > 0`, `land` from touchdown (0.55 s, 0.26 s if it walks off; an ability cancels it) | |
| vortex | `fall`, spinning 12/32 turn a second, scaled by `b.scale`, tinted `#2a4aff` (`#b04aff` for `scene.kind 'mino'`) | |
| `b.carry` | `carry` / `carry_idle` | |
| `b.slowT` | `walk` at its real pace (down to 0.3x) with the neck and head hung low | |
| ending (`g.end`) | the Shake plays `ice` at 1.7x: a paw pat | |

Summon and beam glows are 0.6 of the 2D alphas (as emissive they read stronger).

Wading: where the level's own `bossSlow(g, x, y)` answers below 1 (the fen's shallows and flooded craters) the
grounded boss stands 1.5 px lower, eased. The haste glow trail is gone (fx3d draws the gold afterimage).

## 5. Portrait

`R.bossPortrait(canvas2d, look, yaw[, { clip, frozen }])` -> true, or false when there is no model or no WebGL.
Draws the boss alone, same build as in the game, walking on the spot (0.8x), turned by `yaw` (as `g.boss.face`),
game lighting, transparent background, into the whole canvas. It uses its **own small WebGL context** (made on
first use) and never touches the game's renderer. The frame is fixed for ordinary looks and backs off for long ones
(whip, bird beak + long neck), so nothing is cut while it turns.

## 6. `tools/looks.mjs`

```
PORT=3155 node tools/dev.mjs
node the-endgame-is-3d/tools/looks.mjs --out <dir> [--port 3155] [--only slots,random,acts,rider,portrait,timing,play]
     [--look head=2,horns=1,cow=1] [--pick tail,leap] [--seed 7] [--frames 900] [--eval file.js]
```

Sheets: `slot-<slot>.png`, `coats.png`, `random.png`, `acts-default.png`, `acts-mixed.png` (29 moments, each labelled
with the clip and its time), `rider.png`, `portrait.png`. `timing` prints the clip time on the frame each strike
fires and the mouth point per head; `play` has a bot fight with three random looks and a look change mid-fight.
Exit 1 on a page error or a strike off its frame. `--eval` runs a snippet with `L` (helpers) and `B` (`__bh3`).

## 7. Verified (headless Chrome, SwiftShader)

- All sheets looked at: every option of every slot, cow and fur coats, 10 random looks, all 29 moments on two looks,
  the rider on all five backs, eight portraits (transparent, nothing touching the edge).
- Timing: every strike fires with its clip within one frame of its hit time, including swipe x2, stomp x2 and tail
  x3 (`tail`, `tail_b`, `tail`).
- `looks.mjs --only play`: 3 x 900 frames, no errors. `check.mjs` level 1 (default look) and level 5: no errors, no
  mismatches. `check.mjs` has no way to take a look, hence `play`.

## 8. Known gaps

- Carrying was only seen with a fake prop (jaw and clips right; the prop itself is drawn by world3d at `mouth(g)` and
  was not seen in the mouth).
- The rock pat is the `ice` clip sped up, not a clip of its own; it does not aim at the rock.
- `haste` and `land` are free-running one-shots: the boss can slide a few px while they finish.
- Part clashes inherited from the model (antlers through the frill, mane against antlers) are not fixed here.
- The rider stands on plate tips and mushroom caps rather than between them.
- The portrait's first call compiles its shaders (a short hitch when Phenotype first opens).
- Not tried on a real GPU or in the shell's Phenotype panel itself, only through `R.bossPortrait` in the tool.

## 9. Needs from others

- **core**: please keep the `bossPortrait` import and the `bossPortrait:` member of the `api` object in render3d.js.
- **fx**: `THREE.BufferGeometry.toNonIndexed()` warning comes from fx3d.js line 767, not from the boss.
- **world**: the carried prop should use `ctx.boss.mouth(g)` as it does; the boss's coat for gnashers is
  `coatRamp(g.look)`.

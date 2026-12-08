# Integration (2026-12-08)

The engine (core, world, fx, boss, shell) and the seven level modules put together. Everything below was run on
headless Chrome with SwiftShader at 1280x720 (about 6 fps: pictures, counts and my own timings, not frame rate).
Nothing was committed. `the-endgame-is-me/` was not touched.

## 1. State of the checks

`tools/manifest.mjs`: 47 GLBs. `tools/check.mjs --level 1..8 --frames 1500` was run three times: before any
change, after the engine changes, and at the end. Every run: exit 0, no page errors, no warnings, no count
mismatches, nothing never drawn (Level 1 also passes its Hoard -> preview -> level 2 check).

## 2. What changed

### Known open items of the engine agents

| item | what was done |
|---|---|
| `syncRare` drew plain fireballs, ice disc, beam cylinder under fx3d's | gated on `fx.handles` (`balls`, `ice`, `beam`); `hidePlain` removed from fx3d.js. Checked with `fxshots.mjs --only balls,beam,ice,haste` |
| boss3d's haste glow trail | removed; fx3d's gold afterimage is the only one |
| tools and `respawn()` | `scenes.mjs` title scene now calls `newRun()`; `check.mjs` and `fxshots.mjs` already did |
| Phenotype shows the 3D boss | verified in the real panel from the title: default look and three dice rolls, `#preview3d` unhidden and drawn each time |
| secret level in and out | driven through the shell's own loop: two laps on the wall, the Evil Cow, her cutscene, `'stage'` -> the fen (LOADING card first); the herd, the Minotaur, his cutscene, `'cowunlock'` + `'stage'` -> Level 6 with COW SKIN UNLOCKED; `bosshours.cow.v1` and the MOO achievement written |
| Hoard preview had no texts or barks | `R.project(x, h, y, g)` (per state) and `renderTo`'s `view.after(ctx2d)`; main3d draws `drawWorldText` for the demo over the copied picture, in a 240-wide overlay as the 2D reel |
| ice chunks, zap skeleton, ice wall fold | chunks were already drawn by fx3d (`doIce`). The skeleton and the wall fold are **not done** (see 4) |
| critter views hitch; first visit freezes without the card | world3d makes skinned critter views for at most 5 ms a frame in a running game (all at once when frozen, so tools see everything). main3d puts the LOADING card up for two frames before the first picture of a level not drawn this session (`cold`), and the clock waits |
| title logo | `js/title3d.js`: the 2D title.js with five marked changes (two imports, a glyph for 3, the big word's two letters and their widths). Same stone, drop, thud, break and dust. The logo reads THE ENDGAME IS 3D |

### "Needs from others" in the level and engine docs

| asked by | request | outcome |
|---|---|---|
| castle, wall, city | `worldSync(g, api, dt, t)`: keep and document | kept as written (one line in `W3.sync`); documented in engine-world.md 5, which no longer claims `put()` works from `under/over` |
| city | `props[kind].fadeFor` | kept; documented |
| city | fade height NaN when `scale` is an array | fixed (city's `Scale3` workaround is now harmless) |
| forest | `scale` cannot tell falling from down | `scale(p, g, phase)` |
| forest, farms, wall, village | flames sized by the trunk, hidden inside roofs; budget starves big props | world3d: trees burn over the crown, buildings along the ridge and up the south wall, budget ordered by distance and size (130 / 64). The four modules that add their own roof or crown fire are marked `fire: 'plain'` so nothing doubles; city and castle get the engine's |
| forest | standing trees swapped to the stump at 55% | `burntAt` in the spec; pine, oak, bush never swap while standing |
| farms | default bush half the 2D size | default is now 1.84 to 2.32 (farms, forest, village set their own) |
| farms, city, castle, village | `tintRoles` dead on merged critters and adds | assets3d `tintedGeometry` (`bakedTint`): works for critters and adds; the gnasher takes the boss's coat again. farms' white-cow repaint removed (it would have applied twice); city's and castle's repaints left in (they give the same colours) |
| city | corpses lose their critter's colour | a critter with `variantKey` + `tintRoles` leaves its body in its colours |
| forest, wall | thin smoke | `g.smoke` clouds a third denser, one more puff each |
| forest, village | no game at `decorate` / `grass` time | `ctx.g` is set while the level is built |
| farms | ground fade opt-out | `ground()` may return `fade: false` (farms still returns its own material) |
| village, castle | "placed models that are not loaded" warning | only given once the level's files are all here |
| fen | boss does not sink when wading | boss3d lowers it 1.5 px where the level's `bossSlow` is under 1 |
| wall | does the boss honour `b.scale` and the spin | yes; seen in the cow cutscene |
| castle, forest, farms, village, city | hero crowd over 300 draw calls | partly: heroes out of sight get no view; in a crowd far ones lose outline, then shadow (engine-core.md). Castle on arrival 414 calls (was about 680), bot fight 423 to 441; whole garrison in view in the yard 608 (was about 740) |

Not taken up: `sway` on prop batches (farms draws its own wheat), a `walk` clip in horse.glb (the village's made
walk stands), units fading behind towers, hud ownership of the Minotaur's bar.

## 3. The shell, driven once (pictures looked at)

Sound gate, splash, boot -> title with the new logo over attract mode (city, forest, castle, clearing, wall and
farms seen, never an unready level) -> Phenotype -> New Game -> Level 1 -> pause, Handbook, Humanstiary, Settings,
Controls, resume -> Hoard: Lightning Beam bought (30,000 -> 10,000), preview with barks, Loadout, leave line ->
Level 2, saved -> Save and Quit -> Continue (paused, abilities kept) -> death by a raid, game over card and stats,
dead Loadout, R -> respawn on Level 2 -> `jump(7)`, `win()` -> ending (bars, skip, hearts) -> won card -> New
Game+ (`ng` 1, abilities kept). No page or console errors. Nothing needed fixing beyond the changes above.

## 4. Still open

- **Draw calls in raids.** Scenery is 60 to 250 calls a level; a 40-man adds about 180 and the Castle's garrison
  more. Getting under 300 everywhere needs instanced skinned heroes, which was not attempted.
- **Zapped heroes** flicker white and black; no x-ray skeleton. **Ice Floor** does not fold up walls
  (`level.iceWall`, levels 5 and 6).
- The engine's new roof and crown flames were looked at on the city, the village's trees and the farms only.
- hud.js: level banners over the top third of the field, `SLOWED` under the thought bubble, the Minotaur's bar
  under the banner. The Minotaur reads small from the 3/4 camera.
- The two-frame LOADING card was seen on the fen's arrival (`waiting` 1) but no picture of the card itself was kept.
- Nothing was tried on a real GPU, at other aspect ratios, or with a controller.
- Per-level gaps listed in each `docs/level-<id>.md` "Still open" stand unless named in 2.

## 5. Files touched at integration

`js/render3d.js, js/world3d.js, js/assets3d.js, js/fx3d.js, js/boss3d.js, js/main3d.js, js/title3d.js` (new),
`js/levels3d/{forest,farms,village,wall}.js` (`fire: 'plain'`; farms' cow), `tools/scenes.mjs`,
`assets/manifest.json` (rewritten by the tool), `docs/{engine-core,engine-world,engine-boss,fx,shell,integration}.md`.

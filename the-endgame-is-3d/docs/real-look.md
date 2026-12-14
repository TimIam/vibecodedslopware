# The real look: engine notes

The art contract is `SPEC-REAL.md`. This file is how the engine draws it and where to tune it.

## Switching

For the player it is **Realism**, the ninth choice in the Graphics chooser (`the-endgame-is-me/js/graphics.js`, shared
by the 2D game and this one, with its picture `the-endgame-is-me/graphics/real.webp`), beside Classic and the seven
toon styles of `js/style3d.js`. It is not a style: it swaps the models and the whole render chain, so it is fixed
for a page load. Choosing it, or leaving it, loads the page again with `?graphics=<id>` (and `&resume=1` from the
pause menu, after saving the run), exactly as crossing between the 2D and the 3D game does. The choice is kept under
the styles' own key, `bosshours.style3d` = `real`.

`js/look3d.js` decides once per page load: `?look=real` or `?look=toon` (the tools; nothing is kept), else
`?graphics=`, else `window.__EG_LOOK`, else the kept choice, else toon. `LOOK`, `REAL`, `SURF`, `surfaceOf(role)`
are exported from there; `R.look` says which one is running. While it is on, `style3d.js` holds the style at
`storybook`, which the real look is drawn on (its title, HUD and palettes), and `graphics()` there answers `real`.
A level module's real-look light is `realLight`: the Storybook palette of its `lighting` table with the real keys
over it.

## What changes in the real look

| where | what |
|---|---|
| `assets3d.js` `toon(opts)` / `baseMat(o, { role, surf, vsurf })` | returns a `MeshStandardMaterial` with `userData.surf` (a `SURF` id from the material's role name) instead of a `MeshToonMaterial`. Every caller keeps calling `toon()` |
| `assets3d.js` `patchWorld` → `patchReal` | the same hooks as the toon patch (`extra.color`, `light`, `vertexBegin`, `uniforms`…) plus the surface: roughness, metalness, colour variation and a bump from a 3D noise in the model's own space (`GLSL_SURFACE`: `eg_surf` is the table), leaf translucency, fur and cloth rim, ground speckle. `userData.uniforms` on a material are added to its own program's uniforms (per copy) |
| per-vertex surfaces | where several materials are folded into one mesh (merged heroes and critters, folded scenery in `render3d.js bakedScenery`, baked props in `world3d.js bakeRecord`) the geometry gets an `aSurf` attribute and the material `userData.vsurf` |
| `addOutline` | does nothing. `ctx.place(..., { outline })` hulls are skipped |
| `assets3d.js` `assetUrl(f)` | a file listed in `assets-real/manifest.json` is fetched from `assets-real/` |
| `real3d.js createReal` | the sky as an environment map (PMREM, one per palette), ACES tone mapping, and the post chain: scene → half-float MSAA target with depth → AO (half size, depth-aware blur) → bloom (5-level pyramid) → grade + tone map. `real.uniforms` (`uAO, uBloom, uVignette, uSat, uContrast, uShade`) and `real.ao` (`uRadius, uPower`) are live |
| `render3d.js` | shadow map twice the tier's size (max 4096), softer radius; fog pushed out 1.6×; grass: each tuft a level places becomes `REAL_GRASS` (4) tufts; `R.post = false` draws without the post chain. A `renderTo` picture and tiers 0–1 skip the post chain (same light, renderer tone mapping) |
| `fur3d.js` | shell fur for skinned meshes whose material has `fur_len` and whose geometry has UVs (the boss: `boss3d.js buildBoss`). 16 layers at the top tier, 8 at tiers 2–3, none below |
| `real3d.js realStudio` | the same sky light and tone mapping for the two portrait stages (`boss3d.js bossPortrait`, `portrait3d.js`) |

A level's palette may add `env` (environment intensity, default 0.5), `hemiReal` (0.3), `sunReal` (1.21),
`exposure` (0.95): only read in the real look.

## Tools

- `tools/scenes.mjs --look real [--gpu] [--run file.js]`: staged shots (`--graphics storybook` and the like for a toon
  style; with neither, the page's own default style). `--gpu` uses the machine's GPU instead of
  software GL (about ten times faster). `--run file.js` runs that file as the only scene (`B`, `T`, `S` in scope).
- `tools/looks.mjs --real`: the boss look sheets.
- `tools/check.mjs --url "http://localhost:<port>/the-endgame-is-3d/?look=real"` (also `perf.mjs`, `playthrough.mjs`).
- `tools/humsheet.mjs --look real [--gpu]`: every page of the Humanstiary as the player sees it, a PNG a page, and a
  report of any entry that stayed a 2D sketch.
- `tools/manifest.mjs` writes both manifests.

## State (2026-12-14, after round 2)

Every model in the game has a real-look twin in `assets-real/` (47 files): the boss with all its look options, the
nine heroes and the King, rider, horse and pets, the twelve adds, the ten critters, and the scenery of all eight
levels. Each has a README there with its numbers and weak spots. The modules `js/levels3d/<id>.js` carry each
level's real-look light (`env`, `hemiReal`, `sunReal`, `exposure`) and whatever else it needed, every line
behind `REAL`.

Engine additions in round 2: softer fire, smoke and dust sprites and less additive light (`fx3d.js`); leaf-card
crowns sway in every level (`render3d.js`, the place loop); a vertex of a glow-family material on a folded mesh
shines its own colour, so lit windows and torches bloom on baked buildings (`patchReal`); the caster skeletons'
flash sits on their `tip` socket (`world3d.js`); the portrait stage is a little brighter than the game
(`realStudio`); far trees are thinned further on a low build (`clearing.js`).

Checked: `scenes.mjs --look real --gpu` on Level 1's scenes and level2..level8 with no errors; `check.mjs` on all
eight levels in the real look; `humsheet.mjs --look real` (61 of 61 entries in 3D, no errors); the toon look's
shots unchanged. Tier 1 (`--q 1`: no post chain, no shells) draws Level 1 in about 650 k triangles.

Triangles a frame at tier 4, 1280×720, a 5-man in: Level 1 2.5 M, forest 2.3 M, farms 2.3 M, village 2.1 M, wall
2.0 M, city 2.1 M, castle 3.4 M with its garrison of 180, fen 1.4 M.

## Known gaps

- No LOD models: far trees and buildings cost what near ones do. The governor's tiers cut pixels, shadows, grass
  and fur shells, not scenery triangles.
- The sun's direction is the same in every level, so street fronts and the city wall's near face are in shade
  (asked for by four level agents). A per-level sun direction needs the shadow box and the sky to follow.
- Water (moat, canal, the fen's pools) is the toon sheet with real-look colours; the fen lights its own.
- Baked props do not sway; only placed scenery does.
- The first picture drawn without the post chain (a `renderTo` picture: the Hoard preview) compiles a second set of
  shader programs: one hitch.
- Sky dome, clouds and far hills are the toon ones. Telegraphs and decals are unchanged.
- People: one face per kind, no cloth bones (a raised arm cuts the King's cape), one-bone legs on critters and
  skeletons. The bow does not draw.
- Never measured on a laptop or a phone.

# The Endgame is 3D

The Endgame is 3D, the whole of The Endgame is Me drawn in 3D (three.js r187 vendored, GLB models built by the Blender scripts in `blender/`, no build step).

- Only the assets and the rendering differ: `js/main3d.js` imports the rules, levels, shell modules, sound and music unchanged from `/the-endgame-is-me/js/` and shares its save keys, so never copy rules into this folder.
- `js/render3d.js` is the renderer, `js/levels3d/<id>.js` one module per level, `js/world3d.js` props, critters and adds, `js/boss3d.js` the modular boss, `js/fx3d.js` effects, `js/quality3d.js` the adaptive quality steps (`?q=`, `?fps=1`).
- Start with `docs/SPEC-FULL.md`; every part has a doc in `docs/`.
- Smoke, when buildings fade, face layering, the chat and the controls picture: `docs/screen.md`.
- After adding a GLB run `node the-endgame-is-3d/tools/manifest.mjs`.
- Tests against the dev server: `tools/check.mjs --level 1..8`, `tools/scenes.mjs`, `tools/playthrough.mjs` (a bot plays the whole game); hooks on `window.__bh3`.
- Freezes: `tools/hitch.mjs` (splash and level entry, cold shader cache), `tools/late.mjs` (shaders compiled in play: should be none), `tools/fen.mjs` (the secret level, cow to exit), `tools/switch.mjs` (changing Graphics mid-level). Timings need a real GPU and nothing else running.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Smoke, fading, faces, chat and the controls picture

Tim's round of 31 December 2026. It covers every graphics style and all three views, and replaces anything older the
level docs say about buildings fading, the aim radar or thin smoke.

| What | Where | How it works |
|---|---|---|
| Smoke | `js/smoke3d.js`, used by `fx3d.js`, `world3d.js` (`syncSmoke`) and the levels | Flipbook frames ray-marched once at start, blended frame to frame. A rule cloud keeps the same puff for its whole life (`smokeTracker`), so nothing jumps. |
| Fading buildings | `js/cover3d.js` | Sixty points on the boss's body are tested against the buildings in front of it. Only when more than 75% of them are hidden do those buildings go to 30%; they come back under 66%. Never in first or third person. Levels no longer fade a building for heroes or the aim point (the old `fadeFor` is gone). |
| Runaways | `syncRunners` in `js/render3d.js` | A hero who leaves the map keeps running in the picture and fades by distance from the camera. |
| Aim radar | gone from `js/camera3d.js` | |
| Controls picture | `js/controlsView.js`, `js/playControls.js` | The keyboard and mouse, or a controller once one is used, with the player's own bindings. What is pressed lights up; sticks and mouse move. Yellow on brown in every style. |
| Chat | `js/chat3d.js` | 209 lines. What a hero says over their head is repeated in the chat. The secret level only moos in /ZONE. |
| Hide controls, Hide chat | `js/options3d.js`, the checkboxes in `index.html` (both stylesheets) | Saved as `bosshours.hideControls` and `bosshours.hideChat`. |
| Faces | `js/faces3d.js`, the `aFace` attribute in `js/assets3d.js` | Brows over lids over eyes over face. Found by shape and material role when a model loads, so no GLB changes. |

## Faces

The nudge is towards the camera in depth only, a fraction of the eye's size, and it shrinks near anything worn so a
face never shows through a visor, a brim or a held weapon. Where a pack's mask or goggles carry glowing eyes of their
own over the real ones, the real ones are not drawn. The boss's nudge is halved, because horns and ears are separate
models. Only the king and the horse guy have modelled brows in the toon styles, and no toon hero has lids; every
Realism hero with an open face has both.

## Tools (dev server running)

    node the-endgame-is-3d/tools/faces-check.mjs                 what each GLB's face is made of; fails if the two eyes differ
    node the-endgame-is-3d/tools/faces.mjs --port 3163 --out the-endgame-is-3d/docs/sheets/hero-faces.png
    node the-endgame-is-3d/tools/smoke-bench.mjs --port 3163 --out the-endgame-is-3d/docs/sheets --pick "Baked flipbook"

`sheets/smoke-techniques.png` compares six ways to draw the smoke; the figures are in the `.json` beside it. The
flipbook won: among the steadiest, and far the cheapest to draw. Add `--plain` to `faces.mjs` for the picture without
the layering.

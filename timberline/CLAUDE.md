# Timberline — a tree felling sim

Timberline, a tree felling sim: size up, notch, back cut (or bore cut), wedges and escape route, from an axe to chainsaws to a harvester (three.js r182 + three-bvh-csg from jsDelivr, no build).

- `src/physics.js` is the felling model (holding wood, hinge bend and tear, barber chair, kickback, pinch, hang-ups).
- `src/tree.js` builds the stem and makes the CSG cuts.
- `src/harvester.js` is the machine.
- `src/faller.js` poses the faller (two-bone IK onto the tool handles, stance, walk).
- `src/post.js` is the post-processing (N8AO ambient occlusion, grade, vignette, grain; `src/pp-shim.js` stands in for the `postprocessing` package N8AO imports but this page never uses).
- Models are built in Blender by `tools/blender/build_assets.py` and `tools/blender/build_faller.py` → `assets/models/*.glb`, then `node timberline/tools/pack-models.cjs` packs them into `assets/web/*.js` (the page loads those first).
- Career save is the `localStorage` key `timberline.v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

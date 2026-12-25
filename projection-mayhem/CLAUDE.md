# Projection Mayhem

Projection Mayhem, a first-person projectionist sim with Fight Club references.

- Three.js with assets built by `build_assets.py` in Blender: `assets/shell.glb` is laid out from `layout.json`, which `js/world.js` also reads for colliders and the walk graph, and `assets/library.glb` holds the props and the parts the stubby people are assembled from (`js/people.js`).
- `js/booth.js` runs the projectors (threading, cue marks, changeovers, platters, digital, film breaks) and paints each screen; `js/sim.js` runs days, customers, queues, staff, stock and the story acts; `js/ui.js` holds the registers, the admin computer and the dialogs.
- `js/frames.js` (every film's 3–4 shots, posters, leaders) and `js/splice.js` (the splicing bench) were written by a subagent; `frames-test.html` and `splice-test.html` show them on their own.
- `DESIGN.md` has the arc and the module contract.
- On localhost `window.__pm` steps the game headless (`tp`, `step`, `use`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

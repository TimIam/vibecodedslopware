# Binding Order

Binding Order, a lockpicking simulator drawn as a live blueprint (three.js 0.185.1 from jsDelivr, no build).

- Assets are built in Blender: `tools/build_hands.py` makes the two posed hands (fused anatomical primitives, a small IK puts the thumb and fingers on the pick handle) and `tools/build_locks.py` makes the drilled housings, plugs, bodies and pick blades, writing `assets/locks.json` and `assets/tools.json` (pick outlines) next to the GLBs.
- `js/sim.js` is the mechanics with no DOM: spring stacks, the binding order, the pick as a lever solved against resistance, set/overset/drop, spool and serrated catches, and a separate warded lock.
- `js/locks.js` is the 12-lock job sheet.
- `js/build.js` draws a lock and its internals.
- `js/blueprint.js` has the ghost, hatched section-cap and linework materials.
- `tools/simtest.mjs` (`node binding-order/tools/simtest.mjs`) runs a picking bot and a rake bot over every lock.
- On localhost `window.__bo` drives the hand headless (`set(p, h, T)`, `step(n)`, `start(i, seed)`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

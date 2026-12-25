# Park Inspector

A reverse theme park game: you are the ride inspector of procedurally generated parks. `DESIGN.md` is the spec.

- The inspector's judgement is the game: findings are raw numbers, and `js/code.js` (the code book) is the only judge.
- Defects and finding text are in `js/gen.js` (`KINDS`, `PAPER`, `TESTV`); their visual tells are applied in `js/rides.js`. Coaster forces are real physics in `buildCoaster`.
- After touching `gen.js` run `node park-inspector/tools/simtest.mjs 400`. A perfect-play bot must score exactly 100.
- Models come from `build_assets.py` in Blender. Hook: `__rt`; `?skip&q=low` gives fast test shots.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

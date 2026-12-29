# Orbital Bear

A webcam VTuber studio with a set of avatars, plus an overlay page for OBS.

- The app is `app/`: `index.html` and `studio.js` are the studio, `overlay.html` is for OBS, `core/` is shared code, and `models/<id>/avatar.js` only draws. Run it with `app/server.cjs` (port 4848).
- Accessory ids in `core/gear-list.js` are append-only and mirrored in `server.cjs`.
- Cartoon critters are specs on `core/critter.js`. Chat emotes are in `core/emotes.js`; `REACTIONS` in `core/state.js` is append-only, and avatars without `emotes` in `models/index.js` fall back through `PLAIN`.
- Boggs is an original design. Don't make him look like the well-known emote frog, which belongs to its artist.
- Keep the original Amanita as it is; Amanita 2 is a separate model, and Aggie (a critter) is the cartoon Amanita.
- Dill is a pickle, not a copy of the green astronauts from the well-known rocket game; keep him a pickle. He is `sealed`: his helmet is on when `helmet` is 0 and the button takes it off, so a test of his bare head needs `helmet: 1`. `glass` in a critter spec gives it a helmet of its own.
- Kirk (`models/kirk`, called Sprig in 2.7.0) turns his head about the neck, not the middle of the skull. `renamed()` in `models/index.js` and `OLD` in `server.cjs` keep the old id working.
- Tuber is an original masquerade potato, not the well-known potato toy: keep him purple and gold, with no plug-in parts.
- Hats must miss the eyes and heads must hide hats. `core/gear.js` raises each hat until it clears the balls in `fit.hat.clear`; `up` and `dome` are the hand adjustments. A Santa hat is a flat layer on top, so each 3D avatar's `crown()` returns a `skull` that hides the back of the fur. `tests/poke.js` measures this; add new dress-up avatars to that test's list.
- Tests: `node --test orbital-bear/tests/`. `tracking-recovery.test.mjs` is a stale 1.x test that fails on a missing import.
- To release: raise `VERSION` in `server.cjs`, run `node orbital-bear/tools/pack.mjs`, and fix the zip name on the page.
- Versions before 2.0 are not archived (`SINCE` in `tools/versions.mjs`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

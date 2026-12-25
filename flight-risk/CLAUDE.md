# Flight Risk

A budget flight academy: four craft and twelve tests across three licenses, plus free flight.

- Keep the name, island and characters original: no Pilotwings names or look.
- Tuning: `SPECS` in `js/craft.js` (flight model), `js/missions.js` (tests), `js/sim.js` (landing and walls), `CAM` in `js/game.js` (camera).
- The nose and the path are separate on purpose: angle of attack makes the forces, and the camera follows the path. Don't go back to setting the path directly.
- After any change run `node --test flight-risk/tools/physics.test.mjs` and `node flight-risk/tools/sim.mjs` (the bot must score 55 or more on all twelve).
- A perfect bot hides difficulty: `node flight-risk/tools/human-sky.mjs` flies the skydives with human delays.
- Hooks: `__fr.start(id)`, `fly()`, `bot`, `tick(n)`, `step(n)`, `free(kind)`, `cam(0|1|2)`, `unlockAll()`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Wrath of the Turtle

A storybook mischief game: Seymour won the race, but the statue is of the Hare. Six chapters of grievances.

- Keep the storybook look, the shell-bonking, and the LOGO turtle flourish after each level.
- Rules and tuning are in `js/sim.js` (`T`), chapters in `js/levels.js`, flourishes in `js/logo.js`, playable turtles in `js/turtles.js`. All art is made in code.
- After touching the sim or levels run `tools/sim-check.mjs` for every chapter. `tools/playthrough.mjs <0-5>` plays a chapter in the real page, and `tools/debug-check.mjs` checks the debug mode.
- New solids need a `tag`, and new trigger checks need a row in the level's `zones`. Hook: `__wt`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

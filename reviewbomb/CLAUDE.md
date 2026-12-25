# Reviewbomb the Slop

Review games that disclosed AI use on a fake store called Vapor.

- The joke cuts both ways: proportion wins. Going nuclear on two lines of autocomplete gets ratioed, and going easy on slopware gets called a shill.
- Scoring is in `js/gen.js` (`judge`, `makeOptions`, `applyReview`). Check it with `node reviewbomb/tools/sim.mjs`: the perfect bot should beat the random one by about five to one.
- AI-made parts are drawn smeared in `js/art.js` on purpose, so players can spot them.
- Hook: `__rb` (`fast`, `newRun`, `start`, `open`, `choose`, `best`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Dead Air

Dead Air: A Public Access RPG, an original 16-bit JRPG (256×224, no assets, no build) on the American Idiot RPG engine.

- Story scripts, places and the `finale()` branching are in `js/story.js`.
- The five endings and what unlocks each are in `js/endings.js` (`bus`, `word`, `rerun`, `signoff`, `lowpressure`).
- Battles in `js/battle.js`, foes and balance in `js/foes.js`, party growth, skills and items in `js/party.js`, maps in `js/maps.js`, the 13 songs in `js/songs.js`.
- `window.__da`: `manual(true)`, `step(n)`, `tap(b)`, `bot`; `?ending=<id>` replays an ending.
- `node dead-air-opus56/tools/songs.mjs` checks the score; `PORT=3199 node dead-air-opus56/tools/play.mjs [shotDir] [ending...]` plays the whole game to each ending against `tools/dev.mjs`.
- Save is localStorage `dead-air-save-v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

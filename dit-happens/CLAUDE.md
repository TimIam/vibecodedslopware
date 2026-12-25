# Dit Happens

Dit Happens, a Morse code trainer with single-A graphics: ships signal from the dark and you copy them before they reach the rocks (Canvas 2D and WebAudio, no assets, no build).

- `js/morse.js` has no DOM and holds the code table, Koch order, ARRL Farnsworth timing, the straight-key decoder (`KeyDecoder`) and the rules for what to ask next (`pickChar`, `groupLength`, `allowance`).
- A letter unlocks at `PASS_MARK` copy accuracy.
- `js/game.js` is the night, ship and input flow, `js/scene.js` paints the harbor and ships, `js/audio.js` synthesises the tone and effects.
- Progress and settings are in `localStorage` key `dit-happens-v1`.
- `window.__dh` exposes the state (`G`, `save`, `scene`, `sound`, `startNight`) for headless tests.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Mycelium

Mycelium, a SimAnt-style colony sim where you are the fungus.

- `sim.js` is the whole simulation (no DOM; `node tools/mycelium-balance.mjs [plot] [difficulty] [minutes] [steer]` runs it headless to check the economy), `game.js` is the pixel renderer, HUD and garden map.
- Garden progress is in `localStorage`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

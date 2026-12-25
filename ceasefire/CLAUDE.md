# Ceasefire

Reverse chess: two AI generals play to win, and you walk UN peacekeepers on from the side of the board to force a stalemate.

- Keep the supply-line rule (peacekeepers enter on the a- or h-file, or beside another one): it was part of the original pitch.
- The generals play on a clock and never wait. Each general's move earns an order to insert or move a peacekeeper.
- You win when the side to move has no legal move and is not in check. A checkmate only counts if it still stands at the next tick.
- Missions are tuned in `missions.js`; check balance with `sim.mjs`. Hook: `__cf`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

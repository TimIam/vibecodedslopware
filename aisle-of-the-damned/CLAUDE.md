# Aisle of the Damned

An online action RPG with player-run shops: hunt monsters, stock a cursed supermarket, trade with other players.

- Start with `docs/SHARED-IDS.md` (the contract every module follows) and `docs/HANDOFF.md`. Design is in `docs/DESIGN.md`, art direction in `docs/ART-2.md`. Keep the fishing and cooking art as it is.
- Fixed rules: 128 players a server, PvE or PvP chosen at character creation, no item binding, one primary profession, level cap 25.
- The land has hills and cliffs, but play is flat and height is only drawn: read `docs/TERRAIN.md` before touching the ground, the camera or a zone's layout. After a layout change run `node --test tools/land.test.mjs`.
- The level 25 siege zones, their keeps and the Understock are in `js/siege/` and are not in `W.ZONES` or `W.MONSTERS`: read `docs/SIEGE.md`. `node tools/siege-play.mjs` plays them through.
- After changing items, classes, story or world data, rerun `tools/gen-backend-seed.mjs`. Database fixes go in a new migration in `supabase/migrations/`, never in one already applied.
- Checks in `tools/`: `backend-check`, `items-check`, `world-check`, `story-check`, `duel-sim`, `node --test tools/logic.test.mjs`, and `smoke.mjs` for the browser. Use `?seed=N&frozen` for repeatable shots.
- Finished art is built from `tools/art/` with `node tools/art/build_all.mjs`.
- Localhost is always offline; the game only goes online on the live address.
- Its older versions are not archived (`CLOSED` in `tools/versions.mjs`): copying them once came to over 20 GB.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

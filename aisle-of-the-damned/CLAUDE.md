# Aisle of the Damned

An online action RPG with player-run shops: hunt monsters, stock a cursed supermarket, trade with other players.

- Start with `docs/SHARED-IDS.md` (the contract every module follows) and `docs/HANDOFF.md`. Design is in `docs/DESIGN.md`, art direction in `docs/ART-2.md`. Keep the fishing and cooking art as it is.
- Fixed rules: 128 players a server, PvE or PvP chosen at character creation, no item binding, one primary profession, level cap 25.
- The land has hills and cliffs, but play is flat and height is only drawn: read `docs/TERRAIN.md` before touching the ground, the camera or a zone's layout. After a layout change run `node --test tools/land.test.mjs`.
- After changing items, classes, story or world data, rerun `tools/gen-backend-seed.mjs`. Database fixes go in a new migration in `supabase/migrations/`, never in one already applied.
- Checks in `tools/`: `backend-check`, `items-check`, `world-check`, `story-check`, `duel-sim`, `node --test tools/logic.test.mjs`, and `smoke.mjs` for the browser. Use `?seed=N&frozen` for repeatable shots.
- A crowd (`js/simple.js`, `js/simplify.js`): only the nearest characters are drawn whole (`crowd` in `gfx.js`: 6 low, 10 medium, 16 high, 40 ultra), the rest as one merged, simplified mesh on the same bones, made in a worker from the loaded model. The usual camera sees everybody at the same size, so it goes by who is nearest, not by distance. A new part or material on a character has to work in both (`onSimple` in `chars.js` is the merged one's shader). `__ad.crowd(Infinity)` draws everybody whole, `__ad.crowd(null)` goes back. Checks: `node --test tools/simple.test.mjs`, and on a graphics card `crowd-check.mjs`.
- Far away, scenery, houses and monsters are simpler shapes made in the same worker: read `docs/LOD.md` before touching `js/lod*.js`, instancing or a shared material. `__ad.lod(0)` draws everything whole. Checks: `node --test tools/lod.test.mjs`, and on a graphics card `lod-check.mjs`.
- Agents (computer players) are on the servers flagged `agents` and nowhere else: `js/agents.js` (who they are, and where each is at any moment, from the clock alone, so everybody sees the same), `js/agents-play.js` (near you they are fighters of kind `agent`; tuning in `PLAY`), `js/agent-talk.js` (what they say; asked, they say they are computer players, and every list marks them). Nothing about them is stored or sent, and nothing may count them as people. A character stays on the kind of server it was made on. Checks: `node --test tools/agents.test.mjs`, `backend-agents.mjs`, and on a graphics card `agents-check.mjs`.
- Your group's computer-run members walk in a formation: `js/formation.js` (places and tuning in `FORM`), in the fields, dungeons and, for agents, in town. It only steers this client's own; the pet and the Cart Golem have their own follow code (`PET` in `js/combat.js`). In a fight it moves them round the target and never nearer or farther, so damage stays as it was. Checks: `node --test tools/formation.test.mjs`, `formation-report.mjs` (with and without it, in numbers) and, on a graphics card, `formation-shots.mjs`.
- Finished art is built from `tools/art/` with `node tools/art/build_all.mjs`.
- Localhost is always offline; the game only goes online on the live address.
- Its older versions are not archived (`CLOSED` in `tools/versions.mjs`): copying them once came to over 20 GB.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

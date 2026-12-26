# The Endgame is We

The Endgame is We, the two-player online co-op sequel.

- `tools/fork.mjs` generates `js/world.js`, `js/props.js`, `js/render3d.js` and `js/world3d.js` from the first game and the 3D one, so edit the fork script, never those four.
- `js/session.js` is the lockstep session (both computers run the same world; `dmath.js` keeps the sums identical), `js/net.js` rooms over Supabase Realtime and WebRTC, `js/partner.js` + `js/boss.js` + `js/maps.js` draw the partner in their own graphics style inside yours, `js/levels/` the ten levels and the cow level, `js/story.js` + `js/anime.js` the episodes, `js/title.js` the M that turns into a W, `js/we.js` the page.
- Tests: `tools/sim.mjs` (bots play the campaign), `tools/netsim.mjs` (two copies over a bad line), `tools/cow.mjs`, and against the dev server `tools/duo.mjs` and `tools/quick.mjs` (two real browsers online), `tools/play.mjs` (screenshots).
- Hooks on `window.__we`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

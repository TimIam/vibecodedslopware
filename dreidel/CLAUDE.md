# Nun of Your Business · Online Dreidel

Nun of Your Business, online dreidel for Hanukkah: three.js room (window, menorah on the sill, snow, gelt) with every texture drawn on canvases, no image files.

- `js/physics.js` is the spin with no DOM (a heavy-top model: gyroscopic tilt, precession, wobble, the fall, edge rolls) and runs under Node; it only decides the look.
- The table host picks the letter with crypto and the renderer turns the dreidel a quarter turn or three about its own axis so that letter lands on top.
- `js/rules.js` and `js/table.js` are the game and the table host (no DOM).
- Online tables go over Supabase Realtime broadcast and presence (lobby adverts plus one channel per table; the longest-seated player hosts, the next takes over); bots fill empty seats.
- Gelt lives in `dreidel_players` in the shared Supabase project, reached only through the `dreidel_*` functions (`supabase/migrations/20261218120000_dreidel.sql`): 1,000 a day, buy-in and cash-out (capped at 10x the buy-in), shop purchases.
- `window.__dr` for tests.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

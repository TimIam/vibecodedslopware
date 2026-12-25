# Puck Around & Find Out

Puck Around & Find Out, arcade hockey for up to four online (two a side, computer skaters fill in) or one against the computer.

- Pixel art drawn in code at 480×270 (no assets, no build).
- `js/sim.js` is the whole match with no DOM (skating, passing, the aim marker, goalies, checks, fights, penalties, the computer's play) and runs under Node for balance tests; tuning is `TUNE` at the top.
- `js/net.js` finds players through Supabase Realtime (same project as Craps) and then runs the game over WebRTC data channels from each guest to the host, falling back to Supabase broadcast when no direct line opens; `/api/turn` supplies the relay.
- The host runs the match and sends 30 snapshots a second; guests send buttons and predict their own skater.
- `js/elo.js` is ratings: Elo (K 32, start 1000) kept in three `pafo_` tables in the same Supabase project, reached only through the `pafo_me`, `pafo_ratings`, `pafo_leaderboard` and `pafo_report` functions; a result counts once a player from each side has reported the same score.
- Find a match is a presence queue (`openQueue` in `net.js`) that pairs players and drops them in a room.
- Mouse: left click a teammate passes, anywhere else shoots or checks.
- `window.__pa` on localhost for tests.
- The point is friends playing online; solo against the computer is the side dish.
- Ratings are in `js/elo.js`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

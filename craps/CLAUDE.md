# Craps (DEMO)

Craps (DEMO), a multiplayer 3D casino craps table (three.js 0.160.0, cannon-es 0.20.0 and three/addons from jsDelivr, no build step for the game itself).

- The source is `tools/craps-artifact.html` (kept out of the deploy by `.vercelignore`); run `node tools/build-craps.mjs` to wrap it in the site shell as `craps/index.html`, and commit both.
- The felt layout is drawn on a canvas texture from the `LAYOUT` zones (also the click targets for bets), `resolve()` settles every bet, and the hand, dice set and flick throw live in the pointer handlers and `throwDice()`.
- Turns are two steps: place bets, then set and shoot.
- Multiplayer: on this site the page joins a Supabase Realtime channel on the forageAIv2 project (presence for bankrolls, bets, table state and avatars; broadcast for the 15 Hz hand and dice stream; nothing is stored).
- `?table=code` makes a private table.
- The same source is also a claude.ai artifact, where `claude.use("room")` carries the same data.
- Avatars are drawn as SVG from 13 small numbers (`AV` table).
- Bankroll, bets, avatar and nickname are in `localStorage`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Ten Shoe

A chess opening trainer, called Opening Night until 1 January 2027. The folder, address and save key keep the old name on purpose. Tim asked for "a bunch of mainline" openings on a site that "can basically train you", with categories to pick from.

- **Openings:** `js/openings.js` holds all of it: categories, openings, lines and notes. A note in `{braces}` belongs to the move before it, and shows for the same moves in every line of that opening, so write it once. `?` after a move marks a mistake made on purpose.
- **Keep the ids and line names.** Progress is saved per `opening-id/line-slug/side` in `localStorage` under `opening-night-v1`; renaming a line loses people's progress on it.
- **Review timing:** `GAPS` and `LEARNED` at the top of `js/app.js`. Reply speed is `REPLY_MS`.
- **Rules of chess:** `js/chess.js`. SAN is strict: if the other knight is pinned, write `Nb4`, not `Ncb4`.
- A move from another line of the same opening is never counted as a slip: Drill names the line, Surprise me follows it.

Checks, from the repository root:

- `node opening-night/tools/check.mjs`: rules, and that every line is legal. Add `--deep` after changing lines (30 seconds, many cores): it lists moves that lose material. Gambits and known theory show up there too, so read the list rather than expecting it to be empty. It caught a London line that walked into mate.
- `PORT=3177 node tools/dev.mjs`, then `node opening-night/tools/play.mjs 3177 [shots folder]`: plays every line in Chrome from both sides and tries the controls. Localhost hook: `__on`.

The lines were written from general opening knowledge and checked with that small search, not with a strong engine or a database.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# The Lincoln Test

A benchmark Tim asked for on 29 December 2026: AI models each carve a marble bust of Abraham Lincoln in Sculta, sign
it, and visitors vote between two at a time without knowing the makers. Claude's models were entered first; Tim has
ChatGPT and Google enter theirs. **To add models follow `tools/ENTER.md`.**

- `BRIEF.md` is what every model gets. Changing it makes old and new entries unequal, so don't.
- `busts/<id>/`: `bust.glb`, its `bust.sculta` source (and `make.*` if a script wrote it), `entry.json`, `thumb.webp`.
  **Never edit or improve a bust.** `tools/entry.mjs` checks one, copies it in and rebuilds `entries.json`.
- `viewer.js`: marble, light and framing, the same for all. `hollows()` darkens carved lines from the shape alone.
  The part named `signature` is hidden until the visitor has voted.
- `rank.js`: the Bradley-Terry rating. `app.js`: the page. `NEED` is how many pairs to judge before the names show.
- `/api/lincoln` (`api/lincoln.js`, `lib/lincoln.js`): the server picks and signs each pair, so nobody can choose who
  to vote for. One vote per browser per pair, at most 4 per address per pair and 400 per address per day. The table is
  `lincoln.votes` (`supabase/migrations/20261230000000_lincoln.sql`), reached only through `slop_lincoln`. It uses the
  storefront's Supabase settings, no keys of its own. Entry ids are in the votes: don't rename a folder.

Checks: `npm ci`, then `node --test tools/lincoln.test.mjs`. To try it with votes kept in memory:
`LINCOLN_DEV=1 PORT=3177 node tools/dev.mjs`, then `/lincoln-test/`. `window.__lt` exists on localhost only.

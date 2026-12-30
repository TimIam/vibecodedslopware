# The Lincoln Test

A benchmark Tim asked for on 29 December 2026: AI models each carve a marble bust of Abraham Lincoln in Sculta, sign
it, and visitors judge them without knowing the makers. Claude's models were entered first; Tim has
ChatGPT and Google enter theirs. **To add models follow `tools/ENTER.md`.**

- `BRIEF.md` is what every model gets. Changing it makes old and new entries unequal, so don't.
- `busts/<id>/`: `bust.glb`, its `bust.sculta` source (and `make.*` if a script wrote it), `entry.json`, `thumb.webp`.
  **Never edit or improve a bust.** `tools/entry.mjs` checks one, copies it in and rebuilds `entries.json`.
- `viewer.js`: marble, light and framing, the same for all. `hollows()` darkens carved lines from the shape alone.
  The part named `signature` is hidden until the visitor has voted.
- One ballot, three ways to fill it in (Tim asked for all of them on 30 December 2026, instead of one pair at a time):
  the gallery (stars, and a ranking to drag into order), the knockout (left or right, the loser is out, the last one
  standing goes on top of the ranking) and the tier list. Stars and tiers are one scale: 5 is S, 1 is D, 0 is "Crime
  against humanity". S+ is on show but shut, because no model has gotten there in Tim's opinion: open it only when he says.
- `ballot.js` keeps stars and order in agreement and runs the knockout; `drag.js` is the dragging; `app.js` the page.
  Names show only after sending (or skipping). When busts are added, visitors who have sent can open their ballot again.
- `rank.js`: the Bradley-Terry rating, from who was put above whom. How a ballot becomes votes is explained in
  `supabase/migrations/20261230120000_lincoln_ballots.sql`: about two votes per bust, however long the ballot.
- `/api/lincoln` (`api/lincoln.js`, `lib/lincoln.js`): one ballot per browser (sending again replaces it), at most 5 new
  ones per address per day. Table `lincoln.ballots`, reached only through `slop_lincoln_ballots`. `lincoln.votes` and
  `slop_lincoln` are the first form of the vote; those votes still count. It uses the storefront's Supabase settings, no
  keys of its own. Entry ids are in the ballots: don't rename a folder.

- The motto at the top is Tim's wish. It came from an AI answer, and a search on 30 December 2026 found no source, so it has
  no quotation marks and no name. The Caffin quote under it is real (*American Masters of Sculpture*, 1903, page 14).

Checks: `npm ci`, then `node --test tools/lincoln.test.mjs`. To try it with votes kept in memory:
`LINCOLN_DEV=1 PORT=3177 node tools/dev.mjs`, then `/lincoln-test/`, and with that running `node tools/lincoln-play.mjs` plays all of it on a desktop and a phone size. `window.__lt` exists on localhost only.

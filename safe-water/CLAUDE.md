# Safe Water

Safe Water, a Myst-style node-to-node puzzle adventure in Mark Twain's world (three.js 0.185.1 from jsDelivr, no build, no assets: every model, texture and sound is made in code).

- `js/main.js` is the engine: nodes with positions and headings, links walked by clicking ahead, edge clicks to turn, hot objects found by raycast, documents, saving (`localStorage` key `safewater.v1`) and stereoscope travel, which shows a sepia snapshot of each place rendered at load.
- The hub is `js/study.js` (the octagonal study at Quarry Farm, the stereoscope and its three views, the typewriter finale).
- `js/river.js` is a night steamboat crossing you steer: `depthAt()` is the channel, the leadsman calls the depth, starting across before the cottonwood or sagging off the line puts her on the bar.
- `js/cave.js` meshes McDougal's Cave from a signed distance field with surface nets at load; the candle's lean (`SOURCE` table) points the way through the forks.
- `js/court.js` is Camelot: set Merlin's orrery (sign, moon phase, dragon's head) and pull the handle for the eclipse.
- All readable text is in `js/text.js`.
- On localhost `window.__sw` exposes the engine (`run`, `click`, `goTo`, `activate`, `shot`) for headless tests.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

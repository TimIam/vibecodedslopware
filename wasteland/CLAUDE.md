# Wasteland Planning Commission

An isometric post-apocalyptic city builder: salvage, research, and finally drive out to found a new town.

- `js/data.js` holds all the tables, `js/world.js` is the simulation with no page needed, `js/art.js` draws every sprite in code, `js/render.js` the map, `js/gazette.js` the newspaper.
- The numbers are coupled and were tuned with a bot. After touching any, run `node wasteland/tools/bot.mjs <seed> 900 --quiet` on several seeds (charter done, vehicle around day 285, 30 to 40 deaths) and `node wasteland/tools/combat.mjs`.
- Sprites are drawn per view rotation, so a building recipe must draw all four faces.
- Hook: `__wpc` (`loadJSON`, `dev()`, `step(n)`, `draw()`). URLs: `?skip&seed=N`, `?reset`, `?speed=N`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

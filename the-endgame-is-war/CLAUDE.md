# The Endgame is War

A Total War style game: a turn-based campaign map and real-time battles. Tim's brief: use the realistic model pack of The Endgame is 3D; take over towns and manage them; trade with allies and fight rivals in and between towns; **the battlefield must be the map's own land** (woods, fields, roads, suburbs); ordinary armies (cavalry, archers, swordsmen, horse archers, pikemen, catapults), **not an MMO party**; a tech tree that ends in cannons; each people gets its own additions, balanced in power. Later: **the more gold anyone hoards, the more corrupt they get, for all six peoples** (`GRAFT` in `js/campaign.js`).

## Files

- `js/world.js` the one description of the land. The map, marching and battlefields all read it, so change terrain here only. 1 map unit = 160 battle units. x is east, y is south (battle z).
- `js/data.js` companies, buildings, techs, the six peoples. **Balance lives here**, and in `GRAFT`, `income`, `orderTarget` in `campaign.js`. `FORM` holds how good a company is for its money in real battles; the computer and "Settle it on paper" use it, so re-measure after changing a unit.
- `js/campaign.js` all campaign rules on a plain saveable object. Rivals' turns are a generator.
- `js/field.js` cuts a battlefield out of the land; `js/battle.js` simulates every soldier at 20 Hz without drawing (`TUNE` at the top).
- `js/mapui.js`, `js/battleui.js` the two interfaces. `js/gfx/` the pictures. `js/audio.js` is all made in code; nobody has judged it by ear yet.
- `assets/` is built from The Endgame is 3D's GLBs by `tools/build-*.mjs` (set `NODE_LIBS` to a folder with the libraries they name). Distant pines and wheat are made in `js/gfx/pack.js`, because simplifying the real ones left bare poles.

## Checks

The browser ones need `PORT=3377 node tools/dev.mjs` running from the repo root. In Git Bash also `export MSYS_NO_PATHCONV=1`.

- `sh tools/balance.sh 22 80` 132 campaigns, about 20 s. Every people should average roughly 4 to 6 places. Results swing by half a place or more with fewer games.
- `sh tools/duels.sh` companies for equal money. `node tools/fight.mjs army`, `node tools/fight.mjs storm kingsrest`.
- `node tools/paper.mjs 30 1` does "Settle it on paper" agree with the battle fought out (about 88%).
- `node tools/zones.mjs` every army starts inside its own deployment ground.
- `node tools/play.mjs crown 4 <folder>` plays the real page with a real mouse and saves pictures. Works for all six peoples; run a few side by side.
- `node tools/bshot.mjs out.png '{"fight":{"x":118,"y":70},"run":40,"cam":["fight",0,200]}'` a picture of any battle at any moment. `tools/shot.mjs` for any page.
- `window.__war` (localhost only): `G`, `C`, `start({player,seed})`, `fight({x,y,place,walls,att,def,af,df,season})`. `G.hold = true` stops the clock.

## Traps

- It loads three.js from `/the-endgame-is-3d/vendor/`; moving that breaks this.
- Facing is `atan2(dz, dx)`; models take minus that.
- Saves are in `localStorage` (`endgame-war-save`). New fields need a default for old saves.
- Engines told to hit a wall must stop at range (only rams walk up).
- No studio splash until Tim says so.

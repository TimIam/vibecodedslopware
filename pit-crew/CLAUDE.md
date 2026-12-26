# Pit Crew '26

Pit Crew '26, a reverse racing game: you are the pit crew.

- 16-bit pixel art drawn in code at 512×288 (no assets, no build); the 5×7 bitmap font is `js/font.js`.
- `js/stop.js` is one pit stop as overlapping quicktime events (the keyboard is a map of the car: Q E Z C wheel guns, A D jacks, S fuel, X blower/extinguisher, W driver, arrows nose swap, Space catch and release).
- `js/race.js` is the ten-car race sim: one tank (`TANK`, 5.5 laps) and one set of wear rates (`COMPOUNDS` in `data.js`) for the whole game, so every car makes at least two stops.
- Each tyre wears on its own, faster on the inside of sharp corners and at the front (`curveTable()` reads the bends off the track map).
- Rain, AI pit stops, penalties, and white-flag incidents (about one and a half a season: a crash or breakdown retires a rival, debris, an animal or oil just slows the field, and the slow laps make a stop cheap).
- Urgent radio breaks into chat with "BREAKER!" on a yellow panel.
- `js/data.js` holds the teams, tyres, cast and the six tracks with their mods (`tightLane`, `rain`, `slick`, `sand`, `heat`, `cold`, `walls`, `night`, `doubleStack`).
- `js/banter.js` is the director that slots the crew's lines between stops, and `js/lines/*.js` hold the ~1,700 lines themselves (14 lights-out scripts per track, briefing tips, idle chat, stop reactions, race events).
- Lines are written with the default names and `rename()` swaps in the player's.
- `js/options.js` holds the remappable key bindings (gameplay actions bound to key codes; menus always use the arrows, Enter and Escape), music and sound levels and the music dip during stops, saved under `localStorage` key `pitcrew26.options.v1`.
- The sky behind the grandstand is painted side-on in `scenery()` in `scene.js` (overcast when rain is forecast).
- `js/break.js` is the long season's Summer Shutdown after round 6: a splash, then one of five scenes from `js/minigames/` (fly fishing, the arcade with its claw machine and the original microgames in `micro.js`, a snooker bar, jetskis, hiking), each with a Continue Season button.
- `setConditions()` in `banter.js` keeps lines about the sun, dusk, floodlights or rain to races with that time of day and forecast.
- `js/season.js` builds the calendars (short season: the six tracks with 3 extra laps; long season: 6 extra laps and a second lap of all six with the weather and time of day turned over), `js/lines/pep.js` holds the parts Dev builds each pre-race pep talk from (`pepTalk()` in `banter.js`), and the director plays one conversation at a time and remembers what was said under `localStorage` key `pitcrew26.heard.v1` so a script waits most of its pool before it comes back.
- `js/custom.js` is the team setup (team, driver, principal and crew names, livery colours), saved under `localStorage` key `pitcrew26.team.v1` so it survives new seasons.
- `js/scene.js` bakes each track's pit lane.
- `js/audio.js` synthesises the sound and chiptune.
- Times shown are "TV seconds" (real × 0.35, `TV` in `data.js`).
- Season and best stops are in `localStorage` key `pitcrew26.v1`.
- On localhost `window.__pc` drives it headless (`race(i)`, `step(n)`, `key(k)`, `bot = true` plays every stop) Each minigame belongs to named crew from Team Setup, and after a season a REST ON YOUR LAURELS button fades up for a cat-and-kittens scene in the Team Principal's office (`minigames/laurels.js`).
- `js/debug.js` is a hidden debug screen.
- Before each race a strategy screen sets each car's starting fuel and tyres (`startPlan`, `tyreLaps` in `race.js`); the race runs until every running car takes the flag, classified by laps then time.
- Keep the arcade minigames original and racing-themed.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

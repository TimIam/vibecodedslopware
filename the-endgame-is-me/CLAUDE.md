# The Endgame is Me

The Endgame is Me, a reverse boss fight in top-down pixel art drawn in code at 320×180 (no assets, no build).

- A seven-level campaign: the Clearing (the rock-to-rock patrol, laps, a henge marking the leash), then six scrolling levels you wreck: the Low Wood, the Farms, the Villages, the City Wall (fill the moat with rubble, bash through), inside the walls (north to the castle), and the Castle (90% down wins).
- From level 2 the multiplier is Vengeance (rises with destruction, drains when idle) and progress is Chaos % (raids at 50% and 100%); a store between levels sells abilities, upgrades, slots and looks.
- `js/world.js` is the DOM-free simulation (boss, abilities `ABIL`, heroes `CLASS`/`SKILL`/`BARK`, the horse guy, adds, the director, camera, Vengeance/Chaos, store `ABILITIES`/`LOOKS`).
- `js/props.js` is the scenery engine (props that fall, burn, spread fire and leave pushable rubble; critters; water that rubble fills).
- `js/levels/` holds one module per level (its scenery kinds, animals, adds, world builder and art; the contract is at the top of `levels/index.js`).
- `js/art.js` has the palette, the 3×5 font and the boss sprite sampler (five shapes each for head, neck, back, tail, limbs).
- `js/render.js` draws a frame (offscreen canvases are CPU-backed and new sprites are painted within a per-frame budget).
- `js/main.js` runs the page and the store.
- Winning plays the walk home (`createEnding`/`endingStep` in `world.js`, `paintEnding` in `main.js` and the 3D `main3d.js`), which Tim asked to have back on 27 December 2026. The painted Homecoming (`js/homecoming.js`) stays behind its own button on the results card. `__bh.win()` starts the ending.
- `js/audio.js` synthesises sound and music.
- `js/controls.js` holds the remappable keyboard and controller bindings (the Controls panel, saved as `bosshours.controls`: left stick moves, right stick tank-turns, L3/R3 swipe and stomp) and `js/nav.js` moves the square menu cursor by arrows or gamepad.
- The same game ships as Steam, itch.io and Epic desktop builds from `the-endgame-is-me-desktop/`.
- On localhost `window.__bh` drives it headless (`step`, `freeze`, `zoom`, `level(n)`, `openStore`, `input`, `controls`, `menu`).
- Keep mockups and experiments out of this folder: any commit here publishes a new game version.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Hostile Fauna

Hostile Fauna, a reverse sci-fi FPS RPG: you are the four-million-year-old native, a human colony fleet is sure it is the hero, and your weapons put soldiers back in orbit unharmed.

- Three.js, everything built in code (no assets, no build).
- `js/data.js` holds all the words (soldier barks, billboards, datapads, the two-sided debriefs).
- `js/missions.js` is the five outings, each a `layout(b)` that dresses the map and a `setup(M, a)` that places visitors and returns the objective stages.
- `js/mission.js` runs them (truce, radio subtitles, XP, respawns).
- `js/world.js` is terrain, sky, colliders, ray tests and the builder.
- `js/enemies.js` has every unit, the dropships and Captain Sterling.
- `js/player.js` has movement, the three Returners, Blink, the Stern Look and the skill list.
- `js/models.js` builds the soldiers and machines (merged per type, posed through pivots).
- `js/arms.js` is your arms and weapons on screen.
- `js/scenery.js` holds the shader-side scenery (veined ground, grass, light pools, mist, light shafts, painted hull textures).
- `js/post.js` is the final grade and lens pass.
- `js/proj.js` projectiles.
- `js/fx.js` particles.
- `js/ui.js` HUD, Conclave, dialogue and debrief.
- `js/audio.js` synthesised sound, including the humans' march.
- Save is `localStorage` key `hostilefauna.v1`.
- On localhost `window.__hf` drives it headless (`start(i)`, `bot()`, `step(n)`, `tp`, `state()`); `node hostile-fauna/tools/bot.mjs <0-4>` plays an outing with the bot.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Stay With Me

Stay With Me, a realistic paramedic simulation: drive Medic 14 around Halloran Falls, assess and treat patients against a real-time physiology model, and do invasive procedures by hand through an anatomical model.

- Three.js, everything built in code (no assets, no build).
- The medicine is headless and testable: `js/physio.js` is the patient (circulation, gas exchange, rhythm and arrest, brain and heart injury; runs at `SIM_SPEED` x wall clock), `js/conditions.js` what is wrong with them, `js/meds.js` the drug box (pharmacokinetics, effects, real ampoule strengths), `js/actions.js` every examination and intervention, `js/scenarios.js` the fifteen calls with their scripts and marking rubrics plus the shift order, `js/review.js` the grade and outcome.
- `node stay-with-me/tools/sim.mjs [id] [-t] [-v]` plays every call untreated, textbook and with a classic mistake, and is how balance is tuned.
- The game around it: `js/main.js` boot, title, career loop, saves, test hooks.
- `js/drive.js` vehicle dynamics, traffic, navigation, minimap.
- `js/scene.js` on-scene mode (menus, body picking, CPR and bagging input, monitor keys, drug box, partner).
- `js/procedures.js` needle/blade procedures traced through `js/anatomy.js`.
- `js/gear.js` equipment on the patient.
- `js/story.js` difficulty levels, briefings, cab dialogue, endings.
- `js/gfx.js` renderer, post chain, sky, weather presets, the wet-surface shader patch.
- Art modules: `js/town*.js` the procedural town and its road graph, `js/vehicles.js` ambulance and traffic, `js/human.js` + `js/sdf.js` the SDF-built patient, `js/anatomy.js` internal anatomy and tissue queries, `js/sets*.js` interior sets, `js/monitor.js` the monitor/defibrillator traces and 12-leads, `js/audio.js` all synthesised sound.
- `js/fallback.js` holds crude stand-ins used if one fails to load (`?fallback=all` forces them).
- `dev.html?m=<module>&env=<preset>` views one module; `node stay-with-me/tools/shot.mjs <url> <png> [--eval js]` screenshots on the real GPU.
- Save is `localStorage` key `staywithme.v1`.
- `window.__swm` drives it headless (`call(id)`, `act(id, args)`, `step(simSeconds)`, `skipDrive()`, `state()`); `index.html?call=<id>&skip&diff=student` jumps straight to a scene.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

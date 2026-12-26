# Legacy of Galileo

An orbital freight sim around Jupiter's four big moons, with real n-body physics.

- `js/phys.js` and `js/nav.js` are the physics, `js/flight.js` the autopilot, `js/world.js` money, quotas and weather, `js/dive.js` the probe. All orbits share one plane on purpose.
- After touching `flight.js` run `tools/flight-check.mjs [starling|drover|ox] [light|live]` with full, light and live loads, then a few `tools/campaign.mjs` seeds. The light, nearly empty ship is the hard case.
- **Time skip must never carry her past danger.** The guard is in `flight.js` (`check`, `risk`, `allow`, `maxWarp`): back to ×1 two minutes before a burn, an impact or the last chance to brake. `node --test tools/guard.test.mjs` proves it; run it after any change to flight, `nav.js` or `js/plan.js`.
- `js/plan.js` predicts impacts, the last braking moment and planned burns; `js/bigmap.js` is the full map with the burn handles; `js/map.js` draws the small one and the cockpit screens. The normal legs are locked because orbits share one plane.
- In orbit the camera is turned so the orbital plane lies level (`level` and `survey` in `js/gfx/stage.js`); near the ground, down is down.
- The probe guide is `js/tutor.js`. It pauses the dive, and is off under `?manual`.
- `tools/ui-check.mjs <shotPrefix> [desk|phone|coast|menu|probe]` drives the real page with a mouse. Run two parts at a time at most.
- Other checks: `tools/phys.test.mjs`, `tools/dive-check.mjs`, `tools/cabin-check.mjs`. Cabins follow `docs/CABINS.md`.
- The stars are true for the game's date. `setEpoch(year)` in `js/sky.js` also sets the moons' phases, so changing it moves every launch window.
- `?manual` stops the clock, and `__lg.step(dt)` drives it.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

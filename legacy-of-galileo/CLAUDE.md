# Legacy of Galileo

An orbital freight sim around Jupiter's four big moons, with real n-body physics.

- `js/phys.js` and `js/nav.js` are the physics, `js/flight.js` the autopilot, `js/world.js` money, quotas and weather, `js/dive.js` the probe. All orbits share one plane on purpose.
- After touching `flight.js` run `tools/flight-check.mjs [starling|drover|ox] [light|live]` with full, light and live loads, then a few `tools/campaign.mjs` seeds. The light, nearly empty ship is the hard case.
- Other checks: `tools/phys.test.mjs`, `tools/dive-check.mjs`, `tools/cabin-check.mjs`. Cabins follow `docs/CABINS.md`.
- The stars are true for the game's date. `setEpoch(year)` in `js/sky.js` also sets the moons' phases, so changing it moves every launch window.
- `?manual` stops the clock, and `__lg.step(dt)` drives it.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

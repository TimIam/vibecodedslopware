# Across the Street (tech demo)

Across the Street: a brick walk-up seen from across the street at night, with unscripted residents.

- One game day is one real hour, but people move at real speed. Mostly calm, with rare emergencies. Everything is procedural and small.
- No flicker: no camera sway, calm TVs, moderate lightning, and rendering at 1.5x pixels or more.
- Residents are in `src/people.js`, street events in `src/street.js` and `src/events.js`, trucks in `src/trucks.js`, holidays in `src/holidays.js`, weather in `src/weather.js`. Rooms are lit one by one in `src/shaders.js` so lamps don't leak through walls.
- URL parameters: t, date, season, seed, ff. Hook: `__vy` (`step(sec)`, `setTime('HH:MM')`, `status()`, `render()`).
- `windows-across/` and `across-the-courtyard/` are separate takes on the same idea, not versions of this one.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

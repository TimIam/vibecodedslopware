# A Kerch Too Far

Kerch Bridge strike simulator. Tim asked for real-life physics, Ukraine's whole arsenal, and nets against the Sea Babies.

- `js/sim.js` is the whole simulation with no graphics; `js/view.js` only draws it; `js/arsenal.js` holds the weapon data, operations and stocks.
- **It must stay a game.** Weapon figures are rounded public ones. The defence layout (`layout()`), part strengths (`TOUGH`) and the strait itself are invented. Never swap in real defence positions, real structural data, coordinates or advice on where to hit the real bridge, and keep the note on the menu that says so. The bridge is empty of people.
- Tuning: `BOAT_AIM` (gunners against boats), `GUN`, `SAM`, `TOUGH`, boom `limit`, and `stock` in `OPS`.
- Checks: `node a-kerch-too-far/tools/check.mjs`, and `--bots 10 --op babies|under|rain|all` (run the four at once). The bot plays perfectly, so it should win the first nearly always and the rest more than half the time.
- three.js comes from `/kerch-bridge/vendor/`. The wave formula exists twice, in `sim.js` and the water shader in `view.js`: change both.
- Hooks on localhost: `__kf` (`begin(op)`, `target(fn)`, `net(z, x)`, `add(key)`, `launch()`, `bot()`, `hold(true)`, `step(n)`, `draw()`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# Ant Farm

Ant Farm: a photoreal colony across every monitor. Rebuilt January 2027 because Tim found the old models and ant paths ugly: looks and believable movement are the point.

- `farm.html` is the whole app (one file, plain WebGL2, no libraries, must keep working as an offline download). Edit it directly.
- **Founding rule (Tim's):** it always starts from a lone queen. She lays, the first 8 hatchlings forage, and digging starts only after them. Never add starter workers or ready-made tunnels.
- `src/` builds a Windows `.scr`/`.exe` with no SDK; those binaries are not published because they have not been run yet.

## Where things are in `farm.html`
- Looks: `SPECIES`, `SOILS`, `LIGHTS`, `SIZES` tables; `soilFS` (grains, pebbles, tunnels, garden); models are sculpted from distance functions and meshed at load.
- Food: `poseFood` builds each droppable from models with four eaten stages (`lumpF`, `breadF`, `combF`) or a settled heap (`heapOf`); ants carry matching pieces. Tim called the first versions trash, so judge them zoomed in. Materials numbered 32 and up sink behind the front grains, using the alpha channel of the baked soil.
- Movement: a grid (`cell` = a twelfth of an ant), `sd` = distance to the nearest wall, `pass` = where an ant may stand. `field(k)` is a flood fill per destination and `follow()` walks down it. `TASK` holds the jobs, `updateAnt` the steering (keep right, slide along walls, queue, greet).
- Nest: `planJob` picks tunnels and rooms, `addSpoil` and `crumble` shape the heaps, `census` and `choose` share out the work.

## Checks (each about a minute)
- `node antfarm/tools/check.mjs`: four farms; fails on floating, buried, stuck or piled-up ants, too little digging or feeding, and saves that change.
- `node antfarm/tools/ui.mjs [outdir]`: every control, phone size, `#embed`, and one farm across two windows.
- `node antfarm/tools/shot.mjs <outdir> --secs 900 --cam 3,0,0`: seeded pictures (options at the top of the file).

## Traps
- Stuck ants came from the sand, not the steering: one-grain towers and thin walls by a hole. `crumble` removes them, and the ground line over a hole is its rim.
- The queen has her own movement and never turns round, or she ends up standing on her nose.
- `#menuBtn` uses `all:unset`, so it needs its own `pointer-events:auto` or Customize ignores clicks.
- In `soilFS`, use `G.d` for the offset inside a grain. `p-g.c` is wrong for grains sampled with an offset.
- Every model is sculpted while the page loads. Use `noiseT` and the `skip` argument of `sculpt` for detailed ones: the food first added 3 seconds.
- Saves are v3, in grid cells. Older saves keep their ants and food and dig a new nest.
- `window.__af` (the test hooks) exists on localhost only.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

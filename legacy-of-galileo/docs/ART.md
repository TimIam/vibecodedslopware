# Legacy of Galileo: model brief

A realistic-physics game about running a cargo tender among Jupiter's moons, 23rd century. Everything is hard engineering:
no wings, no swooshes, no glowing trim. Think ISS, Apollo LM, NERVA studies, Discovery II, Endurance, For All Mankind.
Every visible part has a reason: propellant tanks, truss, nuclear thermal engine on a boom behind a shadow shield, radiators,
RCS quads, docking port, antennas, tank domes, foil insulation, lines, handrails, ladders, hatches, windows, floodlights, stencils.
Real proportions: a door is 2 m, a handrail 4 cm, a window 0.5 m. Scale reads from small parts, so spend detail there.

## Rules
- Plain ES module in `js/gfx/<file>.js`, importing only from `./kit.js` (read it first: Builder, M, V, decal, rng, panelSet, canvasTex, THREE).
  Don't edit kit.js; add private helpers and materials in your own file.
- Units metres, **+Y is up / the thrust direction**. Each export is `function name() -> THREE.Group`.
- Budget per model: under 45 draw calls (Builder merges by material), under 180k triangles, builds in under 400 ms, textures <= 1024 made in code.
- Meshes cast and receive shadows. Don't add three.js lights; lamps are `M.lamp(color, power)` emissive parts.
  List lamp positions in `userData.lamps = [{pos:V, color:0x.., blink?:seconds}]`; the game adds glow sprites.
- Colour: off-white and grey hulls, gold/silver foil, bare metal, dark thermal areas, and ONE accent per model used sparingly.
- Use the real sun: hard light on black. Break up big smooth surfaces with panels, seams, pipes, boxes, decals.

## Look at it, repeatedly
`node tools/look.mjs <module> <export> <out prefix> [ground] [az,el,zoom,dy,legs ...]` photographs it (run in legacy-of-galileo/; write pictures to your temp folder).
View from all sides and close (zoom 3 to 6), Read the pictures, criticise them as a film prop supervisor would, fix, repeat at least 4 rounds.
Look for: floating or intersecting parts, z-fighting, stretched textures, toy proportions, empty areas, parts with no function.

## userData contract
Ships: `height`, `radius`; `engines: [{pos:V (nozzle exit plane centre), r: exit radius}]` firing toward -Y; `rcs: [{pos:V, dir:V (exhaust direction)}]` 8 to 16 of them, covering ±X ±Y ±Z;
`dock: V` (docking port face centre, at the top, facing +Y); `setLegs(k)` 0 folded .. 1 deployed, with feet pads touching y=0 when deployed and the group origin at y=0 on the axis; `com: V` rough centre of mass; optional `update(t, dt)` for spinning dishes.
Only touch files you were assigned. Do not commit. No other docs.

## Interiors and sky (added December 2026)
- Interiors: contract in docs/CABINS.md. Kit and host js/gfx/cabin.js, live displays js/gfx/screens.js, one file per craft js/gfx/cab-*.js. Drawn as a third pass over the outside world, so any gap in a cabin shows the world. `stage.view.mode = "cabin"`, gaze in `stage.inside`; the probe uses `deep.look(true)`. `stage.warm()` compiles a cabin at launch to avoid a stutter.
- Check: `node tools/cabin-check.mjs <shotPrefix>`; frame rates `node tools/fps.mjs`.
- Sky: js/sky.js (planets, moons, frames) and assets/stars.bin, baked by tools/build-stars.py from the Yale Bright Star Catalogue. `setEpoch(year)` in phys.js sets the real moon phases for 7 January of that year; the sky is turned so the real Sun falls on the game's SUN direction. The Sun keeps a fixed 9 degree height for shadows (really never above about 3), and stars do not drift against it during a career.

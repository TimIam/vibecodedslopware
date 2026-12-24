# Interiors: brief for one cockpit

The player cycles the camera into the ship and sits in the pilot's seat. It must look like a photograph of a real, used flight deck: Apollo LM, Shuttle,
Soyuz, Orion, Dragon, ISS. No glowing trim, no holograms, no empty sci-fi corridors. Every panel has a job and a label a real one would have.
23rd-century family freight business: hard-worn, repaired, with a few personal things. Density of small real parts is what sells it.

## Files
You own ONE file, `js/gfx/cab-<id>.js`. Import only from `./cabin.js` (read it all first: `Cab` kit, `C` materials, `glow`). Don't edit cabin.js, stage.js or any other file:
if the kit has a bug or lacks something, write a private helper in your file and say so in your report. Don't commit. No docs.

## Frame
Metres, +Y up (thrust pushes you down into the seat), pilot FACES +Z, so the pilot's RIGHT IS -X. Panels and parts face their local +Z: to face the pilot, a panel in front uses rotation about Y of PI.
`k.at(pos, rot, fn)` nests frames. rot is an XYZ Euler, so `[tilt, PI, 0]` tilts about the world X axis after the turn: a console sloping up and away from you has its face normal pointing back and UP. Check with a picture.
`return k.done({deck, eye, look: [yaw, pitch], fov, lights})`. `deck` is the height of your origin above the ship's feet, `eye` the pilot's eye in your frame.
Windows must match the outside hull (given in your task) in number and rough place. Keep the room closed: the world outside is drawn first and shows through ANY gap, so floor, ceiling, back and side walls must seal with no light leaks. Windows are the only openings.
The first view (yaw 0, pitch 0) matters most at 16:9: windows filling roughly the upper 45-55% and the main displays all fully readable below, not cut off, nothing large blocking either.
The game overlays a text box top left (30% x 20%) and buttons bottom right (27% x 20%): keep the key display (pfd) out of the bottom-right corner. The player can look around freely (yaw any, pitch -1.4..1.5) and zoom, so finish ALL directions, also behind and overhead.

## Live parts (already wired to the real flight)
`k.screen(kind, w, h)`: pfd, nav, eng, life, com, pad, herd, tanks, caw. Aspect about 4:3 (caw about 2:1). Face them squarely to the eye and make them big enough to read: the pfd at least 0.26 m wide at 0.75 m.
`k.stick()`, `k.throttle()`, `k.jog()` move with the controls. `k.charm(obj, len)` hangs a keepsake that swings with thrust and drifts weightless.
`k.panel(w, h, title, rows)` lays out labelled switch rows; use many, with believable legends (check the DSL comment). Dimmable self-lit things use `glow(color, power)` (power about 0.6-1.5), never M.lamp.

## Light
Up to 4 `lights` ({pos, color, power about 0.2-1.0}), plus visible lamp fittings where they are. Real sun comes through the windows with shadows. Warm white cabin light, a little cooler over the instruments. Readable but not flat; a flight deck, not an office.

## Budget
Under 45 draw calls and 350k triangles, builds under 500 ms. One 2048 legend sheet (console warns if full; lower `res` or repeat texts).

## Look at it
From legacy-of-galileo/: `node tools/shot.mjs <outPrefix> "<js>" "<js>" ...` writes <outPrefix>-0.png and so on, about 12 s per run whatever the number of views, so batch 5 to 8 views. Put pictures in your own temp folder.
  inside(fly('<id>', 2, at(2, 0.6)), yaw, pitch, zoom)      on the pad at Ganymede in daylight (0 Io, 1 Europa, 2 Ganymede, 3 Callisto; at(k, -0.5) is night)
  inside(fly('<id>', 2, at(2, 0.6), 2e5, {tilt: 1.2, set: {thr: 0.6}}), yaw, pitch, zoom)      in orbit under thrust
  yaw + looks to the pilot's left (+X), pitch + up.
Do at least 5 rounds of look, criticise like a film art director who has sat in the real thing, fix. Read the pictures at zoom 2-3 too. Look for: light leaks, floating or intersecting parts, z-fighting, unreadable or upside-down or mirrored legends, bare walls, toy proportions, black mush, blown-out light, repeated obvious patterns.
Finish with a short report: what is there, final view list you checked, draw calls/triangles, known flaws.

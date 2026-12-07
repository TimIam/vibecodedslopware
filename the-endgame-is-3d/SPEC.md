# The Endgame is 3D (DEMO) — Level 1, The Clearing

Tim's brief (2026-12-07): make Level 1 of The Endgame is Me playable in 3D on vibecodedslopware.com as a demo. **Only
the assets change; everything else stays exactly the same** — rules, numbers, heroes, raids, abilities, controls,
HUD wording, sounds, music, barks. Art style: **somewhat cartoony, like a Miyazaki film** — painterly, warm, lush,
soft. The designs must be our own: no Totoro, Catbus, kodama, Ghibli characters or anything recognisable from a
specific film. Style reference only.

Worktree: `C:\Projects\vibecodedslopware-endgame3d` (branch `endgame-3d`). Do not commit; the orchestrator commits.
Other sessions use other checkouts; touch only `the-endgame-is-3d/`.

## How it is built

- **The rules are not copied.** `the-endgame-is-3d/js/*.js` imports the game's own modules by absolute URL from
  `/the-endgame-is-me/js/` (world.js, props.js, levels/, controls.js, audio.js, music.js, sfc*.js, art.js …). Never edit
  anything under `the-endgame-is-me/`. If a hook is missing, solve it on the 3D side.
- `the-endgame-is-3d/js/main3d.js`: a trimmed copy of the 2D `main.js` flow — sound gate, a simple title/start
  screen ("THE ENDGAME IS 3D — DEMO"), play, pause, game over → respawn into Level 1, and **demo end**: when Level 1 is
  cleared (where the 2D game would open the Hoard / move to level 2), show a "DEMO COMPLETE" panel with the score and
  a link to the full 2D game `/the-endgame-is-me/`. Same fixed step `DT`, same `step(g, readInput(), DT)`.
- `the-endgame-is-3d/js/render3d.js`: three.js scene that reads `g` every frame and mirrors it. 1 world pixel = 1 three
  unit. World x → three X, world y → three Z (south = +Z), height = +Y. `g.boss.face` is atan2(dy, dx) in world space,
  so a model facing +X at rotation.y = 0 needs `rotation.y = -face`.
- HUD: the 2D HUD drawn by a copy of `drawHud` (render.js) onto a transparent 320×180 overlay canvas, scaled up
  pixelated over the 3D view, so the wording and layout are identical. Barks/speech bubbles/floating texts: projected
  from 3D positions onto that overlay.
- Aim: the mouse ray is cast onto the ground plane (Y=0) to get world `mx, my`. Controller aim as in main.js.
- three.js r17x+ vendored in `the-endgame-is-3d/vendor/` (three.module.min.js + GLTFLoader + any addons used), loaded
  with an import map. No CDN.
- Camera: a 3/4 perspective view (about 50–60° down) that always shows the whole henge (the leash, 60 px round the
  A–B path), so aiming and reading the fight work as in 2D. A gentle follow/drift is fine; screen shake from `g.shake`.
- Test hooks on localhost: `window.__bh3` with at least `g`, `mode`, `freeze(on)`, `step(n, input)`, `start()`,
  `shot()` (forces a render), mirroring `__bh` in the 2D main.js.
- Local server: `PORT=31xx node tools/dev.mjs` from the worktree root (pick your own port), page at
  `/the-endgame-is-3d/`. Screenshots: `node datacenter/tools/shot.mjs <url> --out <png> --wait 6000 --eval "…"` (uses
  system Chrome via playwright-core; WebGL works headless — if not, add `--use-angle=swiftshader` there locally only).

## Level 1 facts (from world.js / levels/clearing.js)

- Field 320 × 180. Rock A (92, 98), rock B (228, 98), straight path between them, lane half-width 11, leash 60. The
  henge: standing stones and cairns every 9 px round the leash outline (`leashRing(m, 60, 9)`: every 4th from index 2
  is a cairn, else a stone 3–4 px tall); trees (pine and oak, 2:1) just outside on `leashRing(m, 74, 15)` pushed out
  4–12 px. Copy that placement logic so the henge matches the 2D map.
- Boss: radius 10, default look (snout, bull horns, bare neck, shaggy back, tuft tail, claws, four legs), a sparkle
  marker at the rock it is walking to. Abilities in the demo: Swipe (LMB), Fire Breath (RMB), Stomp (Q), Roar / Shake
  (Space). Rider climbs the fur and is shaken off with Space.
- Heroes (`CLASS` in world.js): warrior (tank, steel), priest (healer, white), druid (healer, orange), rogue
  (yellow), berserker (red), paladin (pink), mage (blue, frost bolt), warlock (purple, shadow bolt, drain beam, pets
  voidwalker/imp), hunter (green, arrows, pet), rider (tan, on a horse, climbs). 5-mans, 25-man raid at lap 10, 40-man
  at lap 20. Corpses stay, ghosts rise, loot drops.

## Asset contract (Blender → GLB)

- Blender 5.1: `C:\Program Files\Blender Foundation\Blender 5.1\blender.exe`, run headless:
  `"$B" --background --factory-startup --python the-endgame-is-3d/blender/<name>.py`. Every asset is built by a
  script in `the-endgame-is-3d/blender/` (reproducible, no hand edits), exported to `the-endgame-is-3d/assets/<name>.glb`.
  Shared helpers go in `blender/common.py` (only the environment agent writes it at first; others may import it or keep
  their own helpers in their own file).
- Units: 1 Blender metre = 1 world px. +X forward (the face direction), +Z up in Blender (glTF exporter converts to
  three's +Y up, +X stays +X, Blender -Y becomes three +Z). Origin at the feet / ground contact, centred.
- Sizes (readable from the 3/4 camera, slightly larger than the 2D sprites): boss ~26 long, ~15 tall at the shoulder;
  heroes ~6–7 tall; horse ~9 long; pets 3–5; standing stones 4–7; cairns ~4; rocks A/B ~9 across; pines 22–34; oaks
  18–26 with wide crowns.
- Low/mid poly, smooth-shaded where organic, under ~8k tris for the boss, ~1.5k per hero, ~3k per tree. Colour from
  material base colour and/or vertex colours (COLOR_0); no image textures unless tiny (≤256²) and embedded. Materials
  named by role (`fur`, `skin`, `cloth_main`, `cloth_trim`, `metal`, `leaf`, `bark`, `stone`, `moss`…) so the engine can
  swap in toon materials and tint (e.g. fur colour, class colour).
- Animated characters: one armature per GLB, clips named exactly as listed below (looping clips loop cleanly). Keep
  bone count small (≤ 24 boss, ≤ 16 hero). Export with `export_animations=True`, `export_skins=True`, NLA/actions as
  separate clips.
  - `boss.glb`: idle, walk, swipe, stomp, breath, roar, shake, hit, evade_run, death. Mouth/jaw bone named `jaw`, a
    bone or empty named `mouth` at the mouth tip (fire breath origin).
  - `hero.glb`: one rigged base body + per-class swappable pieces (or one GLB per class, `hero_<class>.glb` — your call,
    document it in `assets/README.md`). Clips: idle, walk, run (flee), attack_melee, attack_ranged, cast, heal, stunned,
    death. Each class reads at a glance by silhouette + class colour (warrior big shield/plate, priest robe, druid
    antlers/leaves, rogue hood + daggers, berserker axes, paladin hammer, mage pointed hat + staff, warlock horned hood,
    hunter bow + quiver).
  - `rider.glb` (man with sword, tan) + `horse.glb`: rider clips idle, ride, climb, fall, attack, death; horse clips
    idle, gallop, death.
  - `pets.glb` (or separate): pet (hunter's beast), voidwalker, imp — idle, walk, attack, death.
- Static: `env.glb` with separately named objects: `rockA`, `rockB`, `stone_tall`, `stone_short`, `cairn`, `pine_1..3`,
  `oak_1..3`, `bush_1..3`, `flowers_1..3`, `grass_tuft_1..3`, plus ground pieces if any. `props.glb` for loot (sword,
  axe, helm, shield, chest, staff, boots), arrow, bolt shapes, gravestone/ghost if modelled.
- Each agent that makes assets renders preview PNGs of them (Eevee or Workbench, flat warm light, a turnaround and the
  animation key poses) to the scratchpad and looks at them, iterating until they read well and look on-style.

## Look (Miyazaki-ish, our own)

- Palette: sunlit meadow greens (#7fb069, #a7c957, #4f772d), warm cream light (#fff3d6), soft sky blue (#9ec9e2), deep
  forest shadow (#2d4a3e), warm stone (#b8b09a, #8a8574), moss on stones, wildflowers (white, pale yellow, soft pink).
- Toon shading with 3–4 soft steps, warm key light from the upper left, cool fill; soft dark outlines on characters
  (inverted hull or post outline); big soft cumulus clouds drifting, their shadows sliding across the meadow; grass that
  sways in the per-map wind; gentle bloom on fire.
- Boss: a big, endearing-but-menacing shaggy forest beast with bull horns, a long snout, tufted tail, clawed paws. Heroes:
  chunky, round-headed, big-eyed little adventurers, simple faces.
- Fire breath, ground fire, roar rings, telegraphs (where the boss's attack will land, as in the 2D game), frost/shadow
  bolts, drains, ghosts, sparkle marker: done in three.js (particles/shaders), same timings as the 2D draw code.

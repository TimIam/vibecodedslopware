# Toil & Trouble

Toil & Trouble, a 16-bit witches-and-cauldrons side-scroller drawn in code at 384×216 (no assets, no build).

- `js/world.js` is the whole simulation with no DOM (both witches, cauldrons you throw, blast cauldrons, broom riding, the rail cart, the clergy enemies, the Witchfinder boss) and runs under Node.
- `js/worlds.js` lists the seven holiday worlds and their stages.
- Most stages are built at load by `js/gen.js` from a seeded recipe of set pieces, written into the same ASCII as the hand-made levels in `js/levels.js` (legend at the top).
- Ground connected to the bottom of a level is rolling terrain (`buildTerrain` in world.js: a per-pixel height curve with ramps and gentle dips, collided by `solidPx`/`groundY`).
- Characters, cauldrons and pickups are real 3D models rendered in Blender into `art/*.png` sprite sheets by `tools/blender/build_witches.py`, `build_enemies.py` and `build_objects.py` (shared pipeline `spritelib.py`; run headless).
- `js/sprites.js` loads them and falls back to code-drawn puppets (`js/pix.js`) for anything missing or with `?art=0`.
- `js/tiles.js` paints the tile layer, with a slanted top face on every floor.
- `js/backgrounds.js` (parallax backdrops) and `js/audio.js` (all music and sound, synthesised) were written by subagents.
- `node toil-and-trouble/tools/bot.mjs [--wait]` searches each level with the real physics to show it can be finished, `tools/bossbot.mjs` and `bot.mjs boss` check the boss, `tools/probe.mjs` scripts inputs from any tile, and `tools/sheet.html` shows every sprite.
- `window.__tt` on any host (`start(id, {x, y})`, `step(n, input)`, `freeze()`), `?level=<id>` jumps straight in.
- Save is localStorage `toil.save.v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
